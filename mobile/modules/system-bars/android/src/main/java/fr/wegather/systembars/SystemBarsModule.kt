package fr.wegather.systembars

import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.ViewTreeObserver
import android.view.Window
import android.view.WindowInsetsController
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.interfaces.ExtraWindowEventListener
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference
import java.util.WeakHashMap

// Couleur des boutons Android (retour, accueil…).
//
// React Native, react-native-screens et les Modal changent les réglages des
// barres système à des moments imprévisibles, avec l'ancienne méthode
// (systemUiVisibility, jusqu'à Android 11) ou la nouvelle
// (WindowInsetsController). Au lieu de courir après chacun, une garde vérifie
// avant chaque image dessinée que les boutons ont la bonne couleur et la
// remet sinon. La vérification ne fait que lire quelques entiers.
//
// Certaines surcouches (MIUI…) choisissent elles-mêmes la couleur des boutons
// quand la barre est entièrement transparente. Jusqu'à Android 14, la barre
// reçoit donc un fond presque opaque de la couleur de l'app (comme le fait
// Android pour garantir le contraste), et redevient transparente dans les
// visionneuses. À partir d'Android 15, cette couleur est ignorée.

private const val SDK_IGNORES_NAVIGATION_BAR_COLOR = 35

// Fond de l'app (#fff8f5) à 90 % d'opacité.
private val LIGHT_NAVIGATION_BAR_COLOR = Color.argb(0xe6, 0xff, 0xf8, 0xf5)

private fun navigationBarColorFor(dark: Boolean) = if (dark) LIGHT_NAVIGATION_BAR_COLOR else Color.TRANSPARENT

@Suppress("DEPRECATION")
private fun Window.hasNavigationBarButtonsDark(dark: Boolean): Boolean {
  if (Build.VERSION.SDK_INT < SDK_IGNORES_NAVIGATION_BAR_COLOR &&
    navigationBarColor != navigationBarColorFor(dark)
  ) {
    return false
  }
  if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
    val legacyDark = (decorView.systemUiVisibility and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) != 0
    if (legacyDark != dark) return false
  }
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
    val controller = insetsController ?: return true
    val appearanceDark =
      (controller.systemBarsAppearance and WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS) != 0
    if (appearanceDark != dark) return false
  }
  return true
}

@Suppress("DEPRECATION")
private fun Window.setNavigationBarButtonsDark(dark: Boolean) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
    return // Boutons foncés impossibles avant Android 8.
  }
  if (hasNavigationBarButtonsDark(dark)) return

  if (Build.VERSION.SDK_INT < SDK_IGNORES_NAVIGATION_BAR_COLOR) {
    navigationBarColor = navigationBarColorFor(dark)
  }
  if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
    val flags = decorView.systemUiVisibility
    decorView.systemUiVisibility =
      if (dark) {
        flags or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
      } else {
        flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
      }
  }
  WindowInsetsControllerCompat(this, decorView).isAppearanceLightNavigationBars = dark
}

@Suppress("DEPRECATION")
private fun Window.debugState(): Map<String, Any?> {
  val flags = decorView.systemUiVisibility
  val appearance =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) insetsController?.systemBarsAppearance else null
  return mapOf(
    "sdk" to Build.VERSION.SDK_INT,
    "legacyLightNavigationBar" to ((flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) != 0),
    "legacyLightStatusBar" to ((flags and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) != 0),
    "appearance" to appearance,
    "navigationBarColor" to String.format("#%08X", navigationBarColor),
    "buttonsDark" to SystemBarsModule.buttonsDarkForDebug,
  )
}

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

    OnActivityEntersForeground {
      appContext.currentActivity?.window?.let { guard(it) }
    }

    AsyncFunction("setNavigationBarButtonsDark") { dark: Boolean ->
      buttonsDark = dark
      appContext.currentActivity?.window?.let { guard(it) }
      guards.keys.toList().forEach { it.setNavigationBarButtonsDark(dark) }
    }.runOnQueue(Queues.MAIN)

    // Diagnostic (mode développement) : état réel de la fenêtre de l'app.
    AsyncFunction("getDebugState") {
      appContext.currentActivity?.window?.debugState()
    }.runOnQueue(Queues.MAIN)
  }

  // Fenêtres des Modal (visionneuses photo, formulaires…).
  override fun onExtraWindowCreate(window: Window) {
    guard(window)
  }

  override fun onExtraWindowDestroy(window: Window) {
    val listener = guards.remove(window) ?: return
    val observer = window.decorView.viewTreeObserver
    if (observer.isAlive) observer.removeOnPreDrawListener(listener)
  }

  companion object {
    private var buttonsDark = true
    internal val buttonsDarkForDebug get() = buttonsDark
    private val guards = WeakHashMap<Window, ViewTreeObserver.OnPreDrawListener>()

    private fun guard(window: Window) {
      window.setNavigationBarButtonsDark(buttonsDark)
      if (guards.containsKey(window)) return

      // Référence faible : la garde ne doit pas retenir une fenêtre fermée.
      val windowRef = WeakReference(window)
      val listener =
        ViewTreeObserver.OnPreDrawListener {
          windowRef.get()?.setNavigationBarButtonsDark(buttonsDark)
          true
        }
      window.decorView.viewTreeObserver.addOnPreDrawListener(listener)
      guards[window] = listener
    }
  }
}
