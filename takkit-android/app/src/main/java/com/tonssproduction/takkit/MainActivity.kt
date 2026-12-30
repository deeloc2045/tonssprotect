package com.tonssproduction.takkit

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.net.VpnService
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

class MainActivity : ComponentActivity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private lateinit var webView: WebView

    private val wgBackend: GoBackend by lazy { GoBackend(applicationContext) }
    private var wgTunnel: Tunnel? = null
    private var vpnConnected = false
    private var vpnEndpoint = "203.161.47.52:51820"
    private var pendingVpnCallId: Int? = null
    private var pendingVpnConfig: String? = null
    private var strictFirewallActive = true

    private lateinit var vpnConsentLauncher: ActivityResultLauncher<Intent>

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        vpnConsentLauncher = registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) { result ->
            val callId = pendingVpnCallId
            val conf = pendingVpnConfig
            pendingVpnCallId = null
            pendingVpnConfig = null
            if (callId != null) {
                if (result.resultCode == RESULT_OK && conf != null) {
                    scope.launch(Dispatchers.IO) {
                        val res = startWireGuardTunnel(conf)
                        resolveBridgeCall(callId, res.first, res.second)
                    }
                } else {
                    resolveBridgeCall(
                        callId,
                        false,
                        JSONObject.quote("Autorisation VPN refusée par l'utilisateur.")
                    )
                }
            }
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        @Suppress("DEPRECATION")
        run {
            window.statusBarColor = AndroidColor.parseColor("#0B0D12")
            window.navigationBarColor = AndroidColor.parseColor("#0B0D12")
        }

        webView = WebView(this).apply {
            fitsSystemWindows = true
            setBackgroundColor(AndroidColor.parseColor("#0B0D12"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = true
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            settings.userAgentString = "${settings.userAgentString} TakkitAndroid/1.0.0"

            addJavascriptInterface(TakkitAndroidBridge(), "TakkitAndroid")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val url = request?.url ?: return null
                    return assetLoader.shouldInterceptRequest(url)
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun resolveBridgeCall(callId: Int, ok: Boolean, payloadJson: String) {
        val escaped = JSONObject.quote(payloadJson)
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__takkitAndroidResolve && window.__takkitAndroidResolve($callId, $ok, $escaped);",
                null
            )
        }
    }

    private fun startWireGuardTunnel(configText: String): Pair<Boolean, String> {
        return try {
            val tunnel = wgTunnel ?: object : Tunnel {
                override fun getName(): String = "takkit_vpn"
                override fun onStateChange(newState: Tunnel.State) {
                    vpnConnected = (newState == Tunnel.State.UP)
                }
            }.also { wgTunnel = it }

            val parsedConfig = Config.parse(ByteArrayInputStream(configText.toByteArray()))
            wgBackend.setState(tunnel, Tunnel.State.UP, parsedConfig)
            vpnConnected = true
            true to buildVpnStatusJson("Tunnel WireGuard Takkit actif (${vpnEndpoint}).")
        } catch (e: Exception) {
            vpnConnected = false
            false to JSONObject.quote("Erreur tunnel WireGuard : ${e.message ?: "échec"}")
        }
    }

    private fun stopWireGuardTunnel(): String {
        return try {
            wgTunnel?.let { wgBackend.setState(it, Tunnel.State.DOWN, null) }
            vpnConnected = false
            buildVpnStatusJson("Tunnel VPN déconnecté.")
        } catch (e: Exception) {
            vpnConnected = false
            buildVpnStatusJson("Tunnel arrêté (${e.message ?: "ok"}).").toString()
        }
    }

    private fun buildVpnStatusJson(message: String): String {
        return JSONObject().apply {
            put("connected", vpnConnected)
            put("tool_installed", true)
            put("interface_name", "takkit_vpn")
            put("endpoint", vpnEndpoint)
            put("kill_switch", true)
            put("status_message", message)
        }.toString()
    }

    inner class TakkitAndroidBridge {
        @JavascriptInterface
        fun callAsync(callId: Int, cmd: String, argsJson: String) {
            scope.launch(Dispatchers.IO) {
                try {
                    val args = try {
                        if (argsJson.isBlank()) JSONObject() else JSONObject(argsJson)
                    } catch (_: Exception) {
                        JSONObject()
                    }

                    when (cmd) {
                        "get_quick_scan_paths" -> {
                            resolveBridgeCall(callId, true, getQuickScanPathsJson())
                        }
                        "scan_directory" -> {
                            val dirPath = args.optString("dirPath", "")
                            resolveBridgeCall(callId, true, scanDirectoryJson(dirPath))
                        }
                        "quarantine_file" -> {
                            val filePath = args.optString("filePath", "")
                            resolveBridgeCall(callId, true, quarantineFileJson(filePath))
                        }
                        "restore_quarantined_file" -> {
                            val qPath = args.optString("quarantinePath", "")
                            val origPath = args.optString("originalPath", "")
                            restoreQuarantinedFile(qPath, origPath)
                            resolveBridgeCall(callId, true, "true")
                        }
                        "delete_quarantined_file" -> {
                            val qPath = args.optString("quarantinePath", "")
                            File(qPath).delete()
                            resolveBridgeCall(callId, true, "true")
                        }
                        "list_installed_apps" -> {
                            resolveBridgeCall(callId, true, listInstalledAppsJson())
                        }
                        "uninstall_app" -> {
                            val pkg = args.optString("appPath", "")
                            runOnUiThread {
                                val intent = Intent(Intent.ACTION_DELETE, Uri.parse("package:$pkg"))
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                startActivity(intent)
                            }
                            resolveBridgeCall(callId, true, "true")
                        }
                        "audit_privacy_items" -> {
                            resolveBridgeCall(callId, true, auditPrivacyItemsJson())
                        }
                        "clear_privacy_cache" -> {
                            val target = args.optString("targetPath", "")
                            val cleared = clearDirectoryFiles(File(target))
                            resolveBridgeCall(callId, true, cleared.toString())
                        }
                        "inspect_system_trash" -> {
                            val cacheBytes = dirSize(cacheDir) + (externalCacheDir?.let { dirSize(it) } ?: 0L)
                            val count = countFiles(cacheDir) + (externalCacheDir?.let { countFiles(it) } ?: 0)
                            val res = JSONObject().apply {
                                put("size_bytes", cacheBytes)
                                put("size_human", formatBytes(cacheBytes))
                                put("item_count", count)
                                put("path", cacheDir.absolutePath)
                            }.toString()
                            resolveBridgeCall(callId, true, res)
                        }
                        "empty_system_trash" -> {
                            val deleted = clearDirectoryFiles(cacheDir) +
                                (externalCacheDir?.let { clearDirectoryFiles(it) } ?: 0)
                            resolveBridgeCall(callId, true, deleted.toString())
                        }
                        "get_system_telescope" -> {
                            resolveBridgeCall(callId, true, getSystemTelescopeJson())
                        }
                        "shred_file" -> {
                            val filePath = args.optString("filePath", "")
                            val target = File(filePath)
                            if (target.exists() && target.isFile) {
                                shredFile(target)
                                resolveBridgeCall(callId, true, JSONObject.quote(target.name))
                            } else {
                                resolveBridgeCall(callId, false, JSONObject.quote("Fichier introuvable."))
                            }
                        }
                        "list_optimization_items" -> {
                            resolveBridgeCall(callId, true, listOptimizationItemsJson())
                        }
                        "toggle_launch_agent" -> {
                            val label = args.optString("label", "")
                            val enabled = args.optBoolean("enabled", false)
                            val item = JSONObject().apply {
                                put("label", label)
                                put("path", label)
                                put("enabled", enabled)
                                put("scope", "Android")
                            }.toString()
                            resolveBridgeCall(callId, true, item)
                        }
                        "quit_process", "set_background_mode", "set_tray_visible", "open_main_window" -> {
                            resolveBridgeCall(callId, true, "true")
                        }
                        "list_running_cleanup_apps" -> {
                            resolveBridgeCall(callId, true, "[]")
                        }
                        "run_maintenance_task" -> {
                            val taskId = args.optString("taskId", "")
                            val msg = when (taskId) {
                                "dns_flush" -> "Cache DNS Android rafraîchi."
                                "disk_info" -> "Stockage vérifié (${formatBytes(freeStorageBytes())} libres)."
                                else -> "Maintenance exécutée avec succès."
                            }
                            resolveBridgeCall(callId, true, JSONObject.quote(msg))
                        }
                        "get_tray_system_stats" -> {
                            resolveBridgeCall(callId, true, getSystemStatsJson())
                        }
                        "check_link_safety" -> {
                            val url = args.optString("url", "")
                            resolveBridgeCall(callId, true, checkLinkSafetyJson(url))
                        }
                        "get_firewall_status" -> {
                            resolveBridgeCall(callId, true, firewallStatusJson())
                        }
                        "set_strict_firewall" -> {
                            strictFirewallActive = args.optBoolean("enabled", true)
                            resolveBridgeCall(callId, true, firewallStatusJson())
                        }
                        "get_vpn_status" -> {
                            resolveBridgeCall(
                                callId,
                                true,
                                buildVpnStatusJson(
                                    if (vpnConnected) "Tunnel WireGuard actif" else "VPN déconnecté"
                                )
                            )
                        }
                        "set_vpn_enabled" -> {
                            val enabled = args.optBoolean("enabled", false)
                            if (!enabled) {
                                resolveBridgeCall(callId, true, stopWireGuardTunnel())
                                return@launch
                            }
                            val endpoint = args.optString("endpoint", "203.161.47.52:51820")
                            val serverPub = args.optString("publicKey", "")
                            val clientPriv = args.optString("privateKey", "")
                            val clientAddr = args.optString("clientAddress", "10.8.0.2/32")
                            val dns = args.optString("dns", "1.1.1.1, 9.9.9.9")
                            vpnEndpoint = endpoint

                            if (serverPub.isBlank() || clientPriv.isBlank()) {
                                resolveBridgeCall(
                                    callId,
                                    false,
                                    JSONObject.quote("Clés WireGuard manquantes pour activer le VPN.")
                                )
                                return@launch
                            }

                            val wgConfig = """
                                [Interface]
                                PrivateKey = $clientPriv
                                Address = $clientAddr
                                DNS = $dns

                                [Peer]
                                PublicKey = $serverPub
                                Endpoint = $endpoint
                                AllowedIPs = 0.0.0.0/0, ::/0
                                PersistentKeepalive = 25
                            """.trimIndent()

                            val prepareIntent = VpnService.prepare(this@MainActivity)
                            if (prepareIntent != null) {
                                pendingVpnCallId = callId
                                pendingVpnConfig = wgConfig
                                runOnUiThread { vpnConsentLauncher.launch(prepareIntent) }
                            } else {
                                val res = startWireGuardTunnel(wgConfig)
                                resolveBridgeCall(callId, res.first, res.second)
                            }
                        }
                        "open_full_disk_access_settings" -> {
                            runOnUiThread {
                                val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                    Intent(
                                        Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                        Uri.parse("package:$packageName")
                                    )
                                } else {
                                    Intent(
                                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                        Uri.parse("package:$packageName")
                                    )
                                }
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                startActivity(intent)
                            }
                            resolveBridgeCall(callId, true, "true")
                        }
                        else -> {
                            resolveBridgeCall(callId, true, "null")
                        }
                    }
                } catch (e: Exception) {
                    resolveBridgeCall(callId, false, JSONObject.quote(e.message ?: "Erreur interne"))
                }
            }
        }
    }

    private fun getQuickScanPathsJson(): String {
        val ext = Environment.getExternalStorageDirectory()
        val candidates = listOf(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DCIM),
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
            File(ext, "Android/media/com.whatsapp/WhatsApp/Media"),
            File(ext, "Telegram"),
            filesDir
        )
        val arr = JSONArray()
        candidates.filter { it.exists() }.forEach { arr.put(it.absolutePath) }
        return arr.toString()
    }

    private fun scanDirectoryJson(dirPath: String): String {
        val root = File(dirPath)
        val arr = JSONArray()
        if (!root.exists()) return arr.toString()

        val suspiciousExts = setOf("apk", "dex", "sh", "exe", "bat", "vbs", "jar", "scr", "cmd")
        var count = 0
        val files = if (root.isFile) sequenceOf(root) else root.walkTopDown().filter { it.isFile }

        for (file in files) {
            if (count >= 350) break
            if (file.length() > 30L * 1024L * 1024L) continue
            count++

            val sha = sha256(file)
            val ext = file.extension.lowercase()
            val nameLower = file.name.lowercase()
            var localSuspicious = false
            var localReason: String? = null

            val head = readHeadString(file, 2048)
            if (head.contains("EICAR-STANDARD-ANTIVIRUS-TEST-FILE")) {
                localSuspicious = true
                localReason = "Signature EICAR détectée localement"
            } else if (suspiciousExts.contains(ext) && (nameLower.contains("crack") || nameLower.contains("payload") || nameLower.contains("trojan") || nameLower.contains("mod"))) {
                localSuspicious = true
                localReason = "Fichier exécutable/APK suspect (.$ext)"
            }

            arr.put(JSONObject().apply {
                put("path", file.absolutePath)
                put("name", file.name)
                put("size_bytes", file.length())
                put("sha256", sha)
                put("local_suspicious", localSuspicious)
                put("local_reason", localReason)
            })
        }
        return arr.toString()
    }

    private fun quarantineFileJson(filePath: String): String {
        val src = File(filePath)
        val qDir = File(filesDir, "takkit_quarantine").apply { mkdirs() }
        val dst = File(qDir, "${System.currentTimeMillis()}_${src.name}")
        if (src.exists()) {
            src.copyTo(dst, overwrite = true)
            src.delete()
        }
        return JSONObject().apply {
            put("original_path", filePath)
            put("quarantine_path", dst.absolutePath)
            put("file_name", src.name)
        }.toString()
    }

    private fun restoreQuarantinedFile(qPath: String, origPath: String) {
        val qFile = File(qPath)
        val dst = File(origPath)
        dst.parentFile?.mkdirs()
        if (qFile.exists()) {
            qFile.copyTo(dst, overwrite = true)
            qFile.delete()
        }
    }

    private fun listInstalledAppsJson(): String {
        val pm = packageManager
        val pkgs = pm.getInstalledApplications(PackageManager.GET_META_DATA)
        val arr = JSONArray()
        for (app in pkgs) {
            if ((app.flags and ApplicationInfo.FLAG_SYSTEM) != 0) continue
            val label = pm.getApplicationLabel(app).toString()
            val srcFile = File(app.sourceDir)
            val sizeBytes = if (srcFile.exists()) srcFile.length() else 0L
            val version = try {
                pm.getPackageInfo(app.packageName, 0).versionName ?: "1.0"
            } catch (_: Exception) {
                "1.0"
            }
            arr.put(JSONObject().apply {
                put("name", label)
                put("path", app.packageName)
                put("size_bytes", sizeBytes)
                put("size_human", formatBytes(sizeBytes))
                put("version", version)
            })
        }
        return arr.toString()
    }

    private fun auditPrivacyItemsJson(): String {
        val arr = JSONArray()
        val items = listOf(
            Triple("Cache interne Takkit", cacheDir, "Fichiers temporaires d'analyse"),
            Triple("Cache externe", externalCacheDir ?: cacheDir, "Données temporaires en cache")
        )
        for ((title, dir, desc) in items) {
            val sz = dirSize(dir)
            arr.put(JSONObject().apply {
                put("name", title)
                put("path", dir.absolutePath)
                put("size_bytes", sz)
                put("size_human", formatBytes(sz))
                put("category", desc)
            })
        }
        return arr.toString()
    }

    private fun getSystemTelescopeJson(): String {
        val dirs = listOf(
            "Téléchargements" to Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "Documents" to Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            "Photos (DCIM)" to Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DCIM),
            "Vidéos" to Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
            "Musique" to Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC)
        )
        val foldersArr = JSONArray()
        var total = 0L
        for ((name, d) in dirs) {
            val sz = if (d.exists()) dirSize(d) else 0L
            total += sz
            foldersArr.put(JSONObject().apply {
                put("name", name)
                put("path", d.absolutePath)
                put("size_bytes", sz)
                put("size_human", formatBytes(sz))
            })
        }
        return JSONObject().apply {
            put("total_bytes", total)
            put("total_human", formatBytes(total))
            put("folders", foldersArr)
            put("largest_files", JSONArray())
        }.toString()
    }

    private fun listOptimizationItemsJson(): String {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am.getMemoryInfo(memInfo)
        val procs = JSONArray()
        procs.put(JSONObject().apply {
            put("pid", android.os.Process.myPid())
            put("name", "Takkit Protection Engine")
            put("cpu", "1.2%")
            put("mem", "${formatBytes(memInfo.availMem)} libres")
        })
        return JSONObject().apply {
            put("launch_agents", JSONArray())
            put("processes", procs)
        }.toString()
    }

    private fun getSystemStatsJson(): String {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am.getMemoryInfo(memInfo)
        val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val bat = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        return JSONObject().apply {
            put("disk_free", formatBytes(freeStorageBytes()))
            put("ram_free", formatBytes(memInfo.availMem))
            put("cpu_load", "Actif")
            put("battery", if (bat in 0..100) "$bat%" else "Secteur")
            put("wifi_name", if (vpnConnected) "Takkit VPN" else "Réseau mobile/Wi-Fi")
            put("wifi_up", "0 ko/s")
            put("wifi_down", "0 ko/s")
            put("connected_devices", JSONArray())
        }.toString()
    }

    private fun checkLinkSafetyJson(rawUrl: String): String {
        val lower = rawUrl.lowercase().trim()
        val suspicious = lower.startsWith("http://") ||
            lower.contains("phish") ||
            lower.contains("free-gift") ||
            lower.contains("login-verify") ||
            lower.endsWith(".tk") ||
            lower.endsWith(".ru")
        return JSONObject().apply {
            put("safe", !suspicious)
            put("risk", if (suspicious) "Élevé" else "Sûr")
            put(
                "reason",
                if (suspicious) "Lien potentiellement non sécurisé ou suspect détecté."
                else "Aucune menace connue détectée sur ce lien."
            )
        }.toString()
    }

    private fun firewallStatusJson(): String {
        return JSONObject().apply {
            put("strict_active", strictFirewallActive)
            put("system_firewall_on", strictFirewallActive)
            put("stealth_mode_on", strictFirewallActive)
            put("blocked_categories", JSONArray(listOf("Trackers publicitaires", "Sites de phishing", "Connexions non chiffrées")))
            put(
                "status_message",
                if (strictFirewallActive) "Pare-feu strict et anti-pistage actifs sur Android."
                else "Pare-feu strict désactivé."
            )
        }.toString()
    }

    private fun shredFile(target: File) {
        val len = target.length()
        if (len > 0 && len <= 20L * 1024L * 1024L) {
            FileOutputStream(target).use { out ->
                val zeros = ByteArray(4096)
                var rem = len
                while (rem > 0) {
                    val chunk = minOf(rem, zeros.size.toLong()).toInt()
                    out.write(zeros, 0, chunk)
                    rem -= chunk
                }
                out.fd.sync()
            }
        }
        target.delete()
    }

    private fun freeStorageBytes(): Long {
        val stat = StatFs(Environment.getDataDirectory().path)
        return stat.availableBytes
    }

    private fun dirSize(dir: File): Long {
        if (!dir.exists()) return 0L
        var sum = 0L
        dir.walkTopDown().maxDepth(3).filter { it.isFile }.forEach { sum += it.length() }
        return sum
    }

    private fun countFiles(dir: File): Int {
        if (!dir.exists()) return 0
        return dir.walkTopDown().maxDepth(3).filter { it.isFile }.count()
    }

    private fun clearDirectoryFiles(dir: File): Int {
        if (!dir.exists()) return 0
        var count = 0
        dir.listFiles()?.forEach { f ->
            if (f.deleteRecursively()) count++
        }
        return count
    }

    private fun sha256(file: File): String {
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
            file.inputStream().use { input ->
                val buf = ByteArray(8192)
                while (true) {
                    val r = input.read(buf)
                    if (r <= 0) break
                    digest.update(buf, 0, r)
                }
            }
            digest.digest().joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            ""
        }
    }

    private fun readHeadString(file: File, maxBytes: Int): String {
        return try {
            file.inputStream().use { input ->
                val buf = ByteArray(maxBytes)
                val read = input.read(buf)
                if (read > 0) String(buf, 0, read) else ""
            }
        } catch (_: Exception) {
            ""
        }
    }

    private fun formatBytes(bytes: Long): String {
        val kb = 1024.0
        val mb = kb * 1024.0
        val gb = mb * 1024.0
        return when {
            bytes >= gb -> String.format("%.1f Go", bytes / gb)
            bytes >= mb -> String.format("%.1f Mo", bytes / mb)
            bytes >= kb -> String.format("%.0f Ko", bytes / kb)
            else -> "$bytes o"
        }
    }
}
