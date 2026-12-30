package com.otofy.player

import android.content.ComponentName
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

@androidx.media3.common.util.UnstableApi
class OtofyPlayerModule : Module() {
    private val transfers = TransferFiles()
    private val offline = OfflineAudio()
    private val main = Handler(Looper.getMainLooper())
    private var controller: MediaController? = null
    private var generation = 0
    private var revision = 0
    private var visible = true
    private var lastVersion = -1
    private var connecting = false

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) = publish()
    }
    private val progress = Runnable { publish() }

    private fun publish() {
        main.removeCallbacks(progress)
        if (!visible || controller == null) return
        val service = PlaybackService.active ?: return
        val snapshot = service.snapshot(lastVersion != service.version)
        lastVersion = service.version
        sendEvent("state", snapshot + ("revision" to ++revision))
        if (snapshot["playing"] == true) main.postDelayed(progress, 500)
    }

    private fun connect() {
        lastVersion = -1
        if (controller != null) return publish()
        if (connecting) return
        val context = requireNotNull(appContext.reactContext).applicationContext
        val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        val current = ++generation
        connecting = true
        val future = MediaController.Builder(context, token)
            .setListener(object : MediaController.Listener {
                override fun onDisconnected(mediaController: MediaController) {
                    if (controller !== mediaController) return
                    controller = null
                    if (visible) sendEvent("failure", mapOf("message" to "Сервис отключён"))
                }
            }).buildAsync()
        future.addListener({
            val result = runCatching { future.get() }
            if (current != generation) {
                result.getOrNull()?.release()
            } else {
                connecting = false
                result.onSuccess {
                    controller = it
                    it.addListener(listener)
                    publish()
                }.onFailure {
                    sendEvent("failure", mapOf("message" to "Нет связи с аудиосервисом"))
                }
            }
        }, { task -> main.post(task) })
    }

    override fun definition() = ModuleDefinition {
        Name("OtofyPlayer")
        Events("state", "failure", "downloadProgress")
        AsyncFunction("offlineAudio") { key: String, title: String, artist: String, duration: Double, promise: expo.modules.kotlin.Promise ->
            offline.start(requireNotNull(appContext.reactContext).applicationContext,key,Song(title,artist,duration.toLong()),promise) {
                sendEvent("downloadProgress",mapOf("id" to key,"percent" to it))
            }
        }
        Function("cancelAudio") { offline.cancel() }
        AsyncFunction("exportAudio") { hash: String, title: String, artist: String ->
            offline.export(requireNotNull(appContext.reactContext),hash,title,artist)
        }
        AsyncFunction("connect") { connect() }.runOnQueue(Queues.MAIN)
        AsyncFunction("command") { action: String, value: Double ->
            checkNotNull(PlaybackService.active) { "Плеер ещё не подключён" }.command(action, value.toLong())
            publish()
        }.runOnQueue(Queues.MAIN)
        AsyncFunction("readTransfer") { source: String ->
            transfers.read(requireNotNull(appContext.reactContext), source)
        }
        AsyncFunction("saveTransfer") { json: String, promise: expo.modules.kotlin.Promise ->
            transfers.save(appContext.throwingActivity, json, promise)
        }.runOnQueue(Queues.MAIN)
        OnActivityResult { _, (code, result, data) ->
            transfers.result(requireNotNull(appContext.reactContext), code, result, data?.data)
        }
        AsyncFunction("copyCode") { code: String ->
            transfers.copy(requireNotNull(appContext.reactContext), code)
        }.runOnQueue(Queues.MAIN)
        AsyncFunction("avatar") { uri: String, x: Double, y: Double, zoom: Double ->
            encodeAvatar(requireNotNull(appContext.reactContext).contentResolver, android.net.Uri.parse(uri),x,y,zoom)
        }
        AsyncFunction("soundCloud") { query: String, direct: Boolean, offset: Int, key: String, promise: expo.modules.kotlin.Promise ->
            Streams.search(query,direct,offset,key,promise)
        }
        Function("cancelSearch") { key: String -> Streams.cancel(key) }
        AsyncFunction("soundCloudDownload") { id: String -> Streams.download(id) }
        Function("networkReport") { NetworkReport.report() }
        AsyncFunction("listeningCache") { clear: Boolean ->
            ListeningCache.size(requireNotNull(appContext.reactContext),clear).toDouble()
        }
        AsyncFunction("copyPlaybackError") {
            val context = requireNotNull(appContext.reactContext)
            val report = checkNotNull(PlaybackService.active?.lastFailure)
            context.getSystemService(android.content.ClipboardManager::class.java)
                .setPrimaryClip(android.content.ClipData.newPlainText("Otofy playback", report))
        }.runOnQueue(Queues.MAIN)
        AsyncFunction("importAudio") { source: String, name: String ->
            LocalAudio.read(requireNotNull(appContext.reactContext), source, name)
        }
        AsyncFunction("edit") { action: String, key: Int, songs: List<Map<String, Any>> ->
            checkNotNull(PlaybackService.active).edit(action, key, songs)
            publish()
        }.runOnQueue(Queues.MAIN)
        AsyncFunction("sound") { json: String -> checkNotNull(PlaybackService.active).configure(json) }.runOnQueue(Queues.MAIN)
        AsyncFunction("spectrum") { enabled: Boolean -> PlaybackService.active?.spectrum(enabled) ?: emptyList<Double>() }.runOnQueue(Queues.MAIN)
        AsyncFunction("flushTime") { PlaybackService.active?.flushTime() }.runOnQueue(Queues.MAIN)
        AsyncFunction("history") { PlaybackService.active?.history() ?: "[]" }.runOnQueue(Queues.MAIN)
        AsyncFunction("acknowledge") { key: String ->
            PlaybackService.active?.acknowledge(key)
        }.runOnQueue(Queues.MAIN)
        AsyncFunction("discoverConnect") { promise: expo.modules.kotlin.Promise ->
            Thread {
                val found = linkedMapOf<String, org.json.JSONObject>()
                var socket: java.net.DatagramSocket? = null
                try {
                    socket = java.net.DatagramSocket().apply {
                        broadcast = true
                        soTimeout = 350
                    }
                    val probe = "OTOFY_DISCOVER".toByteArray(Charsets.UTF_8)
                    val targets = linkedSetOf("255.255.255.255", "10.0.2.2")
                    runCatching {
                        val ifaces = java.net.NetworkInterface.getNetworkInterfaces()
                        while (ifaces.hasMoreElements()) {
                            val iface = ifaces.nextElement()
                            if (!iface.isUp || iface.isLoopback) continue
                            for (ia in iface.interfaceAddresses) {
                                ia.broadcast?.hostAddress?.takeIf { it.isNotBlank() }?.let { targets.add(it) }
                            }
                        }
                    }
                    for (host in targets) {
                        runCatching {
                            val addr = java.net.InetAddress.getByName(host)
                            socket.send(java.net.DatagramPacket(probe, probe.size, addr, 49218))
                        }
                    }
                    val deadline = System.currentTimeMillis() + 1200L
                    val buf = ByteArray(4096)
                    while (System.currentTimeMillis() < deadline) {
                        val pkt = java.net.DatagramPacket(buf, buf.size)
                        try {
                            socket.receive(pkt)
                            val text = String(pkt.data, 0, pkt.length, Charsets.UTF_8).trim()
                            val obj = org.json.JSONObject(text)
                            if (obj.optString("type") == "OTOFY_CONNECT_ANNOUNCE") {
                                val senderIp = pkt.address?.hostAddress ?: ""
                                if (senderIp.isNotBlank()) obj.put("senderIp", senderIp)
                                val id = obj.optString("serverId").ifBlank { senderIp }
                                found[id] = obj
                            }
                        } catch (_: java.net.SocketTimeoutException) {
                            // keep waiting until deadline
                        } catch (_: Exception) {
                            // ignore malformed UDP packet
                        }
                    }
                } catch (_: Exception) {
                } finally {
                    runCatching { socket?.close() }
                }
                val arr = org.json.JSONArray()
                found.values.forEach { arr.put(it) }
                promise.resolve(arr.toString())
            }.start()
        }
        OnActivityEntersBackground { main.post { visible = false; main.removeCallbacks(progress) } }
        OnActivityEntersForeground { main.post { visible = true; connect() } }
        OnDestroy {
            offline.close()
            main.post {
                generation++
                main.removeCallbacks(progress)
                controller?.removeListener(listener)
                controller?.release()
                controller = null
            }
        }
    }
}
