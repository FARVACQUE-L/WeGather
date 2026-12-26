@file:Suppress("DEPRECATION")

package fr.wegather.systembars

import android.os.Build
import android.view.View
import android.view.ViewTreeObserver
import android.view.Window
import android.view.WindowInsetsController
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
// - Android 8 à 11 : ancien réglage seulement (systemUiVisibility), celui que
//   React Native utilise aussi pour la barre d'état.
// - Android 12 et plus : nouveau réglage (WindowInsetsController).
//
// Android 11 connaît les deux, mais ne recalcule la couleur affichée que si
// l'ancien change. Dès qu'une bibliothèque touche au nouveau (à l'ouverture
// d'une Modal, par exemple), l'ancien est ignoré et l'écran garde une couleur
// périmée. La garde rend alors la main à l'ancien réglage, puis provoque un
// recalcul (voir settle).
//
// Ne pas lire la couleur avec WindowInsetsControllerCompat : jusque dans la
// version 1.17, cette lecture modifie la fenêtre et demande une nouvelle
// image, donc l'app redessinerait sans fin.
//
// Tout ce qui touche à une fenêtre doit tourner sur le fil principal.

// Lus et modifiés sur le fil principal uniquement.
private object Settings {
  var buttonsDark = true

  // Android 11 : attente avant de rétablir l'affichage, le temps que les
  // autres bibliothèques aient fini.
  var settleDelayMs = 50

  // Android 11 : durée du changement sans effet visible qui provoque le recalcul.
  var nudgeMs = 50
}

private fun Window.hasLegacyFlag(flag: Int): Boolean = (decorView.systemUiVisibility and flag) != 0

private fun Window.setLegacyFlag(flag: Int, enabled: Boolean) {
  if (hasLegacyFlag(flag) == enabled) return

  val flags = decorView.systemUiVisibility
  decorView.systemUiVisibility = if (enabled) flags or flag else flags and flag.inv()
}

private class NavigationBarGuard(window: Window) : ViewTreeObserver.OnPreDrawListener {
  // Référence faible : la garde ne doit pas retenir une fenêtre fermée.
  private val windowRef = WeakReference(window)
  private var statusBarDark = window.hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR)
  private var isControllerSet = false
  private var wasImmersive: Boolean? = null

  // Diagnostic.
  var drawCount = 0
    private set
  var settleCount = 0
    private set

  private val beginSettle = Runnable { beginSettle() }
  private val endSettle = Runnable { endSettle() }

  fun apply() {
    val window = windowRef.get() ?: return
    val dark = Settings.buttonsDark

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val controller = window.insetsController ?: return
      val flag = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
      val isDark = (controller.systemBarsAppearance and flag) != 0
      // Sans premier réglage, Android ne renvoie pas la couleur du thème.
      if (isControllerSet && isDark == dark) return
      isControllerSet = true
      controller.setSystemBarsAppearance(if (dark) flag else 0, flag)
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      window.setLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR, dark)
    } // Avant Android 8, les boutons foncés n'existent pas.
  }

  override fun onPreDraw(): Boolean {
    drawCount += 1
    settleIfStatusBarChanged()
    apply()
    return true
  }

  private fun settleIfStatusBarChanged() {
    val window = windowRef.get() ?: return
    val isDark = window.hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR)
    if (isDark == statusBarDark) return

    statusBarDark = isDark
    settle()
  }

  // Android 11 : resynchronise l'affichage avec les réglages.
  fun settle() {
    if (Build.VERSION.SDK_INT != Build.VERSION_CODES.R) return

    UiThreadUtil.removeOnUiThread(beginSettle)
    UiThreadUtil.runOnUiThread(beginSettle, Settings.settleDelayMs.toLong())
  }

  private fun beginSettle() {
    val window = windowRef.get() ?: return
    if (!window.decorView.isAttachedToWindow) return

    settleCount += 1
    // Renvoyer les attributs de la fenêtre efface le nouveau réglage :
    // Android repart de l'ancien.
    window.setAttributes(window.attributes)
    apply()

    // « Immersif » n'a aucun effet tant que les barres sont affichées, mais
    // son changement oblige Android à recalculer la couleur des boutons.
    if (wasImmersive == null) {
      val isImmersive = window.hasLegacyFlag(View.SYSTEM_UI_FLAG_IMMERSIVE)
      wasImmersive = isImmersive
      window.setLegacyFlag(View.SYSTEM_UI_FLAG_IMMERSIVE, !isImmersive)
    }
    UiThreadUtil.removeOnUiThread(endSettle)
    UiThreadUtil.runOnUiThread(endSettle, Settings.nudgeMs.toLong())
  }

  private fun endSettle() {
    val immersive = wasImmersive ?: return
    wasImmersive = null
    windowRef.get()?.setLegacyFlag(View.SYSTEM_UI_FLAG_IMMERSIVE, immersive)
  }
}

private val guards = WeakHashMap<Window, NavigationBarGuard>()

private fun guard(window: Window) {
  guards.getOrPut(window) {
    NavigationBarGuard(window).also { window.decorView.viewTreeObserver.addOnPreDrawListener(it) }
  }
}

private fun applyToGuardedWindows() {
  guards.values.toList().forEach {
    it.apply()
    it.settle()
  }
}

private fun Window.debugState(): Map<String, Any?> =
  mapOf(
    "sdk" to Build.VERSION.SDK_INT,
    "wantedDark" to Settings.buttonsDark,
    "navDark" to hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR),
    "statusDark" to hasLegacyFlag(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR),
    // Android 11 : doit rester à 0 (nouveau réglage inutilisé).
    "controller" to
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) insetsController?.systemBarsAppearance else null,
    "settleCount" to guards[this]?.settleCount,
    "drawCount" to guards[this]?.drawCount,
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
      UiThreadUtil.runOnUiThread { applyToAllWindows() }
    }

    AsyncFunction("setNavigationBarButtonsDark") { dark: Boolean ->
      Settings.buttonsDark = dark
      applyToAllWindows()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("configure") { settleDelayMs: Int, nudgeMs: Int ->
      Settings.settleDelayMs = settleDelayMs
      Settings.nudgeMs = nudgeMs
    }.runOnQueue(Queues.MAIN)

    // Diagnostic (mode développement) : état réel de la fenêtre de l'app.
    AsyncFunction("getDebugState") {
      appContext.currentActivity?.window?.debugState()
    }.runOnQueue(Queues.MAIN)
  }

  // Fenêtres des Modal (visionneuses photo, formulaires…). React Native
  // appelle ces deux méthodes sur le fil principal. D'autres bibliothèques y
  // touchent aussi à la fenêtre de l'app : toutes sont donc rétablies.
  override fun onExtraWindowCreate(window: Window) {
    guard(window)
    applyToGuardedWindows()
  }

  override fun onExtraWindowDestroy(window: Window) {
    guards.remove(window)?.let { guard ->
      val observer = window.decorView.viewTreeObserver
      if (observer.isAlive) observer.removeOnPreDrawListener(guard)
    }
    applyToGuardedWindows()
  }

  private fun applyToAllWindows() {
    appContext.currentActivity?.window?.let { guard(it) }
    applyToGuardedWindows()
  }
}
