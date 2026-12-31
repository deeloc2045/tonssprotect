package com.tonssproduction.takkit

import android.content.Context
import android.content.Intent
import android.net.VpnService
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import java.io.BufferedReader
import java.io.StringReader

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
        val wgConfigText = """
            [Interface]
            PrivateKey = ${node.privateKey}
            Address = ${node.clientAddress}
            DNS = ${node.dns}

            [Peer]
            PublicKey = ${node.publicKey}
            Endpoint = ${node.endpoint}
            AllowedIPs = 0.0.0.0/0, ::/0
            PersistentKeepalive = 25
        """.trimIndent()

        val config = Config.parse(BufferedReader(StringReader(wgConfigText)))
        backend.setState(tunnel, Tunnel.State.UP, config)
    }

    fun disconnect() {
        backend.setState(tunnel, Tunnel.State.DOWN, null)
    }
}
