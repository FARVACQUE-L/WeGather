package fr.wegather.systembars

import android.os.Build
import android.view.View
import android.view.Window
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.interfaces.ExtraWindowEventListener
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Collections
import java.util.WeakHashMap

// Couleur des boutons Android (retour, accueil…).
//
// Jusqu'à Android 11, React Native change la barre d'état avec l'ancienne
// méthode (systemUiVisibility), qui prend alors le dessus sur la nouvelle
// (WindowInsetsController) utilisée par expo-navigation-bar : les boutons
// repassaient en blanc. Le réglage est donc aussi posé avec l'ancienne
// méthode, que React Native conserve en changeant la barre d'état.
@Suppress("DEPRECATION")
internal fun Window.setNavigationBarButtonsDark(dark: Boolean) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
    return // Boutons foncés impossibles avant Android 8.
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

    AsyncFunction("setNavigationBarButtonsDark") { dark: Boolean ->
      buttonsDark = dark
      appContext.throwingActivity.window.setNavigationBarButtonsDark(dark)
      extraWindows.forEach { it.setNavigationBarButtonsDark(dark) }
    }.runOnQueue(Queues.MAIN)
  }

  // Fenêtres des Modal (visionneuses photo, formulaires…).
  override fun onExtraWindowCreate(window: Window) {
    extraWindows.add(window)
    window.setNavigationBarButtonsDark(buttonsDark)
  }

  override fun onExtraWindowDestroy(window: Window) {
    extraWindows.remove(window)
  }

  companion object {
    private var buttonsDark = true
    private val extraWindows = Collections.newSetFromMap<Window>(WeakHashMap())
  }
}
