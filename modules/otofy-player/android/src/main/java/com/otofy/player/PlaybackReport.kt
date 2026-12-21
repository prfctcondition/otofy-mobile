package com.otofy.player

import java.io.IOException
import java.net.*
import javax.net.ssl.SSLException

internal enum class FailureStage { YT_PLAYER, YT_PROBE, SC_RESOLVE, YT_RESOLVE }
internal class StreamFailure(val stage: FailureStage, cause: Throwable? = null, status: String = "") :
    IOException(stage.name, cause) {
    val result = when (status) {
        "LOGIN_REQUIRED", "UNPLAYABLE", "ERROR", "AGE_CHECK_REQUIRED", "LIVE_STREAM_OFFLINE" -> status
        else -> null
    }
}

// Only fixed labels and numeric codes. Never serialize exception messages or request data.
internal fun playbackCause(error: Throwable): String {
    val chain = generateSequence(error) { it.cause }.take(12).toList()
    val stage = chain.filterIsInstance<StreamFailure>().lastOrNull()
    val reason = chain.asReversed().firstNotNullOfOrNull {
        when (it) {
            is UnknownHostException -> "DNS"
            is SocketTimeoutException -> "TIMEOUT"
            is SSLException -> "TLS"
            is ConnectException -> "CONNECT"
            is NoRouteToHostException -> "NO_ROUTE"
            is SocketException -> "SOCKET"
            is CatalogHttp -> "HTTP"
            is java.io.FileNotFoundException -> "FILE_NOT_FOUND"
            is SecurityException -> "PERMISSION"
            is IllegalArgumentException -> "INVALID_ARGUMENT"
            else -> null
        }
    }
    return listOfNotNull(stage?.stage?.name, stage?.result, reason).joinToString(" ").ifEmpty { "MEDIA3" }
}

internal fun playbackSource(id: String?) = when {
    id == null -> "UNKNOWN"
    id.startsWith("YT:") -> "YT"
    id.startsWith("SC:") -> "SC"
    id.startsWith("LOCAL:audius-") -> "AUDIUS"
    else -> "FILE"
}
