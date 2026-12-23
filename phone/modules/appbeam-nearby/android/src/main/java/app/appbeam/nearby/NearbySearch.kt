package app.appbeam.nearby

import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Handler
import android.os.Looper
import android.util.Log

private const val SERVICE_TYPE = "_appbeam._tcp."
private const val TAG = "AppBeamNearby"

/**
 * Android reports only the name of a service at first. Its details have to be
 * resolved separately, and older versions can resolve just one at a time, so
 * services wait in a queue. All state lives on the main thread.
 */
internal class NearbySearch(
  private val manager: NsdManager,
  private val onChange: (List<Map<String, String>>) -> Unit
) {
  private val main = Handler(Looper.getMainLooper())
  private val projects = linkedMapOf<String, Map<String, String>>()
  private val waiting = ArrayDeque<NsdServiceInfo>()
  private var isResolving = false
  private var isActive = false

  private val listener = object : NsdManager.DiscoveryListener {
    override fun onDiscoveryStarted(serviceType: String) = Unit

    override fun onDiscoveryStopped(serviceType: String) = Unit

    override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
      Log.w(TAG, "Search could not start: $errorCode")
    }

    override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit

    override fun onServiceFound(service: NsdServiceInfo) {
      main.post {
        if (isActive) {
          waiting.addLast(service)
          resolveNext()
        }
      }
    }

    override fun onServiceLost(service: NsdServiceInfo) {
      main.post {
        waiting.removeAll { it.serviceName == service.serviceName }
        if (projects.remove(service.serviceName) != null) {
          publish()
        }
      }
    }
  }

  fun start() {
    main.post {
      isActive = true
      manager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
    }
  }

  fun stop() {
    main.post {
      isActive = false
      waiting.clear()
      projects.clear()
      runCatching { manager.stopServiceDiscovery(listener) }
    }
  }

  @Suppress("DEPRECATION")
  private fun resolveNext() {
    if (isResolving || !isActive) {
      return
    }
    val service = waiting.removeFirstOrNull() ?: return
    isResolving = true
    manager.resolveService(
      service,
      object : NsdManager.ResolveListener {
        override fun onServiceResolved(resolved: NsdServiceInfo) {
          main.post { finishResolving(service.serviceName, resolved) }
        }

        override fun onResolveFailed(failed: NsdServiceInfo, errorCode: Int) {
          Log.w(TAG, "Could not read ${service.serviceName}: $errorCode")
          main.post { finishResolving(service.serviceName, null) }
        }
      }
    )
  }

  private fun finishResolving(name: String, resolved: NsdServiceInfo?) {
    isResolving = false
    if (isActive && resolved != null) {
      val details = resolved.attributes
        .mapNotNull { (key, value) -> value?.let { key to String(it, Charsets.UTF_8) } }
        .toMap()
      if (details["url"] != null) {
        projects[name] = details
        publish()
      }
    }
    resolveNext()
  }

  private fun publish() {
    if (isActive) {
      onChange(projects.values.toList())
    }
  }
}
