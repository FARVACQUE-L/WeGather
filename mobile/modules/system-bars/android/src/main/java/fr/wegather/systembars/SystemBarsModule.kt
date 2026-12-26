package fr.wegather.systembars

import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.ViewTreeObserver
import android.view.Window
import android.view.WindowInsetsController
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.interfaces.ExtraWindowEventListener
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference
import java.util.WeakHashMap

// Couleur des boutons Android (retour, accueil…).
//
// Une garde par fenêtre vérifie avant chaque image que les boutons ont la
// bonne couleur, et la remet sinon.
//
// Jusqu'à Android 11, cela ne suffit pas : quand React Native change la
// couleur de la barre d'état, les boutons peuvent s'afficher en blanc alors
// que le réglage lu est toujours « foncé » (constaté sous MIUI 12). Réécrire
// la même valeur est alors sans effet : la garde passe un court instant par
// « clair » pour qu'Android reçoive un vrai changement.
//
// Tout ce qui touche à une fenêtre doit tourner sur le fil principal.

// Voile clair standard d'Android derrière les boutons.
private val LIGHT_BACKGROUND = Color.argb(0xe6, 0xff, 0xff, 0xff)

// Lus et modifiés sur le fil principal uniquement.
private object Settings {
  var buttonsDark = true

  // Durée du passage par « clair » ; 0 : désactivé.
  var refreshHoldMs = 100

  // Voile clair derrière les boutons foncés (jusqu'à Android 14).
  var lightBackground = false
}

@Suppress("DEPRECATION")
private fun Window.hasLegacyFlag(flag: Int): Boolean = (decorView.systemUiVisibility and flag) != 0

@Suppress("DEPRECATION")
private fun Window.applyBackground(dark: Boolean) {
  if (Build.VERSION.SDK_INT >= 35) return // Couleur ignorée depuis Android 15.

  if (Settings.lightBackground && dark) {
    if (navigationBarColor != LIGHT_BACKGROUND) navigationBarColor = LIGHT_BACKGROUND
  } else if (navigationBarColor == LIGHT_BACKGROUND) {
    navigationBarColor = Color.TRANSPARENT
  }
}

@Suppress("DEPRECATION")
private fun Window.applyButtons(dark: Boolean) {
  if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R &&
    hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) != dark
  ) {
    val flags = decorView.systemUiVisibility
    decorView.systemUiVisibility =
      if (dark) {
        flags or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
      } else {
        flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
      }
  }

  val controller = WindowInsetsControllerCompat(this, decorView)
  if (controller.isAppearanceLightNavigationBars != dark) {
    controller.isAppearanceLightNavigationBars = dark
  }
}

private class NavigationBarGuard(window: Window) : ViewTreeObserver.OnPreDrawListener {
  // Référence faible : la garde ne doit pas retenir une fenêtre fermée.
  private val windowRef = WeakReference(window)
  private var statusBarDark = window.hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR)
  private var isRefreshing = false
  private val endRefresh = Runnable {
    isRefreshing = false
    apply()
  }

  // Diagnostic : nombre de passages par « clair ».
  var refreshCount = 0
    private set

  fun apply() {
    val window = windowRef.get() ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return // Boutons foncés impossibles.

    window.applyBackground(Settings.buttonsDark)
    window.applyButtons(Settings.buttonsDark && !isRefreshing)
  }

  override fun onPreDraw(): Boolean {
    refreshIfStatusBarChanged()
    apply()
    return true
  }

  private fun refreshIfStatusBarChanged() {
    if (Build.VERSION.SDK_INT > Build.VERSION_CODES.R) return
    val window = windowRef.get() ?: return

    val isDark = window.hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR)
    if (isDark == statusBarDark) return
    statusBarDark = isDark

    if (!Settings.buttonsDark || Settings.refreshHoldMs <= 0) return
    isRefreshing = true
    refreshCount += 1
    UiThreadUtil.removeOnUiThread(endRefresh)
    UiThreadUtil.runOnUiThread(endRefresh, Settings.refreshHoldMs.toLong())
  }
}

private val guards = WeakHashMap<Window, NavigationBarGuard>()

private fun guard(window: Window) {
  val guard =
    guards.getOrPut(window) {
      NavigationBarGuard(window).also { window.decorView.viewTreeObserver.addOnPreDrawListener(it) }
    }
  guard.apply()
}

@Suppress("DEPRECATION")
private fun Window.debugState(): Map<String, Any?> =
  mapOf(
    "sdk" to Build.VERSION.SDK_INT,
    "wantedDark" to Settings.buttonsDark,
    "legacyNavDark" to hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR),
    "legacyStatusDark" to hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR),
    "controllerNavDark" to
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        insetsController?.let {
          (it.systemBarsAppearance and WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS) != 0
        }
      } else {
        null
      },
    "navigationBarColor" to String.format("#%08X", navigationBarColor),
    "refreshCount" to guards[this]?.refreshCount,
  )

class SystemBarsModule : Module(), ExtraWindowEventListener {
  private val reactContext get() = appContext.reactContext as? ReactApplicationContext

  override fun definition() = ModuleDefinition {
    Name("WeGatherSystemBars")

    OnCreate {
      reactContext?.addExtraWindowEventListener(this@SystemBarsModule)
    }

    OnDestroy {
      reactContext?.removeExtraWindowEventListener(this@SystemBarsModule)
    }

    // Au démarrage, Expo rejoue cet événement depuis le fil JavaScript :
    // sans ce renvoi vers le fil principal, l'app plante au lancement.
    OnActivityEntersForeground {
      UiThreadUtil.runOnUiThread { guardActivityWindow() }
    }

    AsyncFunction("setNavigationBarButtonsDark") { dark: Boolean ->
      Settings.buttonsDark = dark
      applyToAllWindows()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("configure") { refreshHoldMs: Int, lightBackground: Boolean ->
      Settings.refreshHoldMs = refreshHoldMs
      Settings.lightBackground = lightBackground
      applyToAllWindows()
    }.runOnQueue(Queues.MAIN)

    // Diagnostic (mode développement) : état réel de la fenêtre de l'app.
    AsyncFunction("getDebugState") {
      appContext.currentActivity?.window?.debugState()
    }.runOnQueue(Queues.MAIN)
  }

  // Fenêtres des Modal (visionneuses photo, formulaires…). React Native
  // appelle ces deux méthodes sur le fil principal.
  override fun onExtraWindowCreate(window: Window) {
    guard(window)
  }

  override fun onExtraWindowDestroy(window: Window) {
    val guard = guards.remove(window) ?: return
    val observer = window.decorView.viewTreeObserver
    if (observer.isAlive) observer.removeOnPreDrawListener(guard)
  }

  private fun guardActivityWindow() {
    appContext.currentActivity?.window?.let { guard(it) }
  }

  private fun applyToAllWindows() {
    guardActivityWindow()
    guards.values.toList().forEach { it.apply() }
  }
}
