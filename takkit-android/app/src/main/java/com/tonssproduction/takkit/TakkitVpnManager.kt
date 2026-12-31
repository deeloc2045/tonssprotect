package com.tonssproduction.takkit

import android.content.Context
import android.content.Intent
import android.net.VpnService
import com.wireguard.android.backend.BackendException
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.BadConfigException
import com.wireguard.config.Config
import java.io.BufferedReader
import java.io.StringReader

data class VpnTunnelStats(
    val rxBytes: Long = 0L,
    val txBytes: Long = 0L
)

class TakkitVpnManager(
    context: Context,
    private val onStateChanged: (Boolean) -> Unit
) {
    private val appContext = context.applicationContext
    private val backend: GoBackend by lazy { GoBackend(appContext) }

    private val tunnel = object : Tunnel {
        override fun getName(): String = "TakkitVPN"
        override fun onStateChange(newState: Tunnel.State) {
            onStateChanged(newState == Tunnel.State.UP)
        }
    }

    fun prepareVpn(context: Context): Intent? {
        return VpnService.prepare(context)
    }

    fun connect(node: VpnNodeConfig) {
        val priv = node.privateKey.trim()
        val addr = node.clientAddress.trim().ifEmpty { "10.8.0.2/32" }
        val dns = node.dns.trim().ifEmpty { "1.1.1.1, 9.9.9.9" }
        val pub = node.publicKey.trim()
        val ep = node.endpoint.trim()
        val allowedIps = if (addr.contains(":")) "0.0.0.0/0, ::/0" else "0.0.0.0/0"

        val wgConfigText = """
            [Interface]
            PrivateKey = $priv
            Address = $addr
            DNS = $dns
            MTU = 1280

            [Peer]
            PublicKey = $pub
            Endpoint = $ep
            AllowedIPs = $allowedIps
            PersistentKeepalive = 25
        """.trimIndent()

        try {
            val config = Config.parse(BufferedReader(StringReader(wgConfigText)))
            backend.setState(tunnel, Tunnel.State.UP, config)
        } catch (e: BackendException) {
            val detail = e.reason?.name ?: e.message ?: "Erreur GoBackend"
            throw IllegalStateException("WireGuard ($detail)", e)
        } catch (e: BadConfigException) {
            val detail = e.reason?.name ?: e.message ?: "Configuration invalide"
            throw IllegalStateException("Config WireGuard ($detail)", e)
        } catch (e: Throwable) {
            val msg = e.message?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName
            throw IllegalStateException(msg, e)
        }
    }

    fun getTunnelStats(): VpnTunnelStats {
        return try {
            val stats = backend.getStatistics(tunnel)
            VpnTunnelStats(
                rxBytes = stats.totalRx(),
                txBytes = stats.totalTx()
            )
        } catch (_: Throwable) {
            VpnTunnelStats()
        }
    }

    fun disconnect() {
        try {
            backend.setState(tunnel, Tunnel.State.DOWN, null)
        } catch (_: Throwable) {
        }
    }
}
