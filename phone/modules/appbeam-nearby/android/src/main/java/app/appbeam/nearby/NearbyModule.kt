package app.appbeam.nearby

import android.content.Context
import android.net.nsd.NsdManager
import android.net.wifi.WifiManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val ON_CHANGE = "onChange"

/** Finds projects that the `beam` command announces on the Wi-Fi. */
class NearbyModule : Module() {
  private var search: NearbySearch? = null
  private var multicastLock: WifiManager.MulticastLock? = null

  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AppBeamNearby")

    Events(ON_CHANGE)

    Function("start") {
      start()
    }

    Function("stop") {
      stop()
    }

    OnDestroy {
      stop()
    }
  }

  @Synchronized
  private fun start() {
    if (search != null) {
      return
    }
    // Some phones drop multicast packets, which discovery relies on, unless an app holds this lock.
    val wifi = context.getSystemService(Context.WIFI_SERVICE) as WifiManager
    multicastLock = wifi.createMulticastLock("appbeam-nearby").apply {
      setReferenceCounted(false)
      acquire()
    }
    val manager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    search = NearbySearch(manager) { projects ->
      sendEvent(ON_CHANGE, mapOf("projects" to projects))
    }.also { it.start() }
  }

  @Synchronized
  private fun stop() {
    search?.stop()
    search = null
    multicastLock?.release()
    multicastLock = null
  }
}
