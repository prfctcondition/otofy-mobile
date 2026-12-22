package com.otofy.player

import android.net.DnsResolver
import android.os.Build
import android.os.CancellationSignal
import okhttp3.Dns
import okhttp3.OkHttpClient
import java.net.InetAddress
import java.net.UnknownHostException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

// Stay on Android's default network, including VPN and Private DNS, even after a failure.
internal object AudioNetwork : Dns {
    val client = OkHttpClient.Builder().dns(this).followSslRedirects(false)
        .connectTimeout(6,TimeUnit.SECONDS).readTimeout(12,TimeUnit.SECONDS).build()

    override fun lookup(hostname: String): List<InetAddress> {
        val first = try { return Dns.SYSTEM.lookup(hostname) } catch (e: UnknownHostException) { e }
        try {
            Thread.sleep(450)
            if (Build.VERSION.SDK_INT < 29) return Dns.SYSTEM.lookup(hostname)
            val signal = CancellationSignal()
            val ready = CountDownLatch(1)
            var answer = emptyList<InetAddress>()
            try {
                DnsResolver.getInstance().query(null,hostname,DnsResolver.FLAG_NO_CACHE_LOOKUP,
                    { it.run() },signal,object : DnsResolver.Callback<List<InetAddress>> {
                        override fun onAnswer(value: List<InetAddress>, rcode: Int) {
                            if (rcode == 0) answer = value
                            ready.countDown()
                        }
                        override fun onError(error: DnsResolver.DnsException) = ready.countDown()
                    })
                if (ready.await(2200,TimeUnit.MILLISECONDS) && answer.isNotEmpty()) return answer
            } finally { signal.cancel() }
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        } catch (_: RuntimeException) { /* Network was removed. */ }
        throw first
    }
}
