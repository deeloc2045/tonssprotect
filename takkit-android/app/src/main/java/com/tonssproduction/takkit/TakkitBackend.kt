package com.tonssproduction.takkit

import android.app.ActivityManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import android.util.Base64
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

object TakkitBackend {
    const val BASE_URL = "https://tonssprotect.tonssproduction.com"
    const val TAKKIT_VERSION = "v1.0.0"
    private const val EICAR_SIGNATURE = "EICAR-STANDARD-ANTIVIRUS-TEST-FILE"
    private const val EICAR_HASH = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f"

    private val SENSITIVE_PERMISSIONS = mapOf(
        "android.permission.CAMERA" to "Caméra",
        "android.permission.RECORD_AUDIO" to "Micro",
        "android.permission.ACCESS_FINE_LOCATION" to "Localisation",
        "android.permission.ACCESS_COARSE_LOCATION" to "Position approx.",
        "android.permission.READ_CONTACTS" to "Contacts",
        "android.permission.READ_SMS" to "SMS",
        "android.permission.RECEIVE_SMS" to "Réception SMS",
        "android.permission.SYSTEM_ALERT_WINDOW" to "Superposition"
    )

    fun getDeviceId(context: Context): String {
        val prefs = context.getSharedPreferences("takkit_prefs", Context.MODE_PRIVATE)
        val existing = prefs.getString("device_id", null)
        if (!existing.isNullOrBlank()) return existing
        val androidId = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
        val id = "android-${androidId ?: System.currentTimeMillis()}"
        prefs.edit().putString("device_id", id).apply()
        return id
    }

    fun runDeviceScan(
        context: Context,
        fullScan: Boolean,
        email: String?,
        onProgress: (Int, String) -> Unit
    ): Pair<Int, List<ScanAlert>> {
        val alerts = mutableListOf<ScanAlert>()
        var scanned = 0
        val pm = context.packageManager

        // 1. Analyse des applications installées (APK)
        onProgress(10, "Analyse des applications installées...")
        val apps = pm.getInstalledApplications(PackageManager.GET_META_DATA)
        val userApps = apps.filter { (it.flags and ApplicationInfo.FLAG_SYSTEM) == 0 }
        for ((index, app) in userApps.withIndex()) {
            scanned++
            val label = pm.getApplicationLabel(app).toString()
            val apkFile = File(app.sourceDir)
            if (apkFile.exists() && apkFile.length() < 40L * 1024L * 1024L) {
                val hash = sha256(apkFile)
                if (hash == EICAR_HASH || checkHashWithCloud(hash)) {
                    alerts.add(
                        ScanAlert(
                            id = "apk-${app.packageName}",
                            title = "$label (APK suspect)",
                            detail = "Signature malveillante détectée (${app.packageName}).",
                            path = null,
                            severity = "Critique",
                            category = "Application"
                        )
                    )
                }
            }
            val pct = 10 + ((index + 1) * 35 / userApps.size.coerceAtLeast(1))
            onProgress(pct, "App : $label")
        }

        // 2. Analyse des dossiers sensibles
        val ext = Environment.getExternalStorageDirectory()
        val folders = buildList {
            add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS))
            add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS))
            add(File(ext, "Android/media/com.whatsapp/WhatsApp/Media"))
            add(File(ext, "Telegram"))
            if (fullScan) {
                add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DCIM))
                add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES))
                add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES))
            }
        }.filter { it.exists() }

        val maxFiles = if (fullScan) 600 else 200
        val suspiciousExts = setOf("apk", "dex", "sh", "exe", "bat", "vbs", "jar", "scr", "cmd")
        var fileCount = 0

        for ((fIdx, dir) in folders.withIndex()) {
            onProgress(45 + ((fIdx + 1) * 45 / folders.size.coerceAtLeast(1)), "Dossier : ${dir.name}")
            val walk = dir.walkTopDown().maxDepth(if (fullScan) 4 else 2).filter { it.isFile }
            for (file in walk) {
                if (fileCount >= maxFiles) break
                if (file.length() > 25L * 1024L * 1024L) continue
                fileCount++
                scanned++

                val head = readHeadString(file, 2048)
                val extLower = file.extension.lowercase()
                val nameLower = file.name.lowercase()
                val hash = sha256(file)

                if (head.contains(EICAR_SIGNATURE) || hash == EICAR_HASH) {
                    alerts.add(
                        ScanAlert(
                            id = "file-${file.absolutePath}",
                            title = file.name,
                            detail = "Signature EICAR détectée dans ${file.parentFile?.name ?: "Stockage"}",
                            path = file.absolutePath,
                            severity = "Critique",
                            category = "Fichier"
                        )
                    )
                } else if (suspiciousExts.contains(extLower) &&
                    (nameLower.contains("crack") || nameLower.contains("payload") ||
                        nameLower.contains("trojan") || nameLower.contains("hack"))
                ) {
                    alerts.add(
                        ScanAlert(
                            id = "file-${file.absolutePath}",
                            title = file.name,
                            detail = "Fichier exécutable/APK suspect (.$extLower)",
                            path = file.absolutePath,
                            severity = "Élevé",
                            category = "Fichier"
                        )
                    )
                } else if (checkHashWithCloud(hash)) {
                    alerts.add(
                        ScanAlert(
                            id = "cloud-${file.absolutePath}",
                            title = file.name,
                            detail = "Menace connue confirmée par TonssProtect Cloud",
                            path = file.absolutePath,
                            severity = "Critique",
                            category = "Cloud"
                        )
                    )
                }
            }
        }

        onProgress(95, "Synchronisation du rapport SOC...")
        submitScanReport(context, email, fullScan, scanned, alerts)
        onProgress(100, "Analyse terminée")
        return scanned to alerts
    }

    fun auditPrivacyApps(context: Context): List<PrivacyAppAudit> {
        val pm = context.packageManager
        val pkgs = pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)
        val result = mutableListOf<PrivacyAppAudit>()

        for (pkg in pkgs) {
            val appInfo = pkg.applicationInfo ?: continue
            if ((appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0) continue
            val requested = pkg.requestedPermissions ?: continue
            val flags = pkg.requestedPermissionsFlags

            val grantedSensitive = mutableListOf<String>()
            for (i in requested.indices) {
                val perm = requested[i]
                val label = SENSITIVE_PERMISSIONS[perm] ?: continue
                val isGranted = flags != null && i < flags.size &&
                    (flags[i] and android.content.pm.PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0
                if (isGranted) grantedSensitive.add(label)
            }
            if (grantedSensitive.isNotEmpty()) {
                result.add(
                    PrivacyAppAudit(
                        appName = pm.getApplicationLabel(appInfo).toString(),
                        packageName = pkg.packageName,
                        permissions = grantedSensitive.distinct()
                    )
                )
            }
        }
        return result.sortedByDescending { it.permissions.size }
    }

    fun quarantineFile(context: Context, path: String): QuarantineEntry? {
        val src = File(path)
        if (!src.exists()) return null
        val qDir = File(context.filesDir, "takkit_quarantine").apply { mkdirs() }
        val dst = File(qDir, "${System.currentTimeMillis()}__${src.name}")
        src.copyTo(dst, overwrite = true)
        val size = formatBytes(src.length())
        src.delete()

        val prefs = context.getSharedPreferences("takkit_quarantine_meta", Context.MODE_PRIVATE)
        prefs.edit().putString(dst.absolutePath, path).apply()

        return QuarantineEntry(
            originalPath = path,
            quarantinePath = dst.absolutePath,
            fileName = src.name,
            sizeHuman = size
        )
    }

    fun listQuarantine(context: Context): List<QuarantineEntry> {
        val qDir = File(context.filesDir, "takkit_quarantine")
        if (!qDir.exists()) return emptyList()
        val prefs = context.getSharedPreferences("takkit_quarantine_meta", Context.MODE_PRIVATE)
        return qDir.listFiles()?.filter { it.isFile }?.map { f ->
            val orig = prefs.getString(f.absolutePath, f.name.substringAfter("__")) ?: f.name
            QuarantineEntry(
                originalPath = orig,
                quarantinePath = f.absolutePath,
                fileName = f.name.substringAfter("__"),
                sizeHuman = formatBytes(f.length())
            )
        } ?: emptyList()
    }

    fun restoreQuarantine(context: Context, entry: QuarantineEntry): Boolean {
        val qFile = File(entry.quarantinePath)
        if (!qFile.exists()) return false
        val dst = File(entry.originalPath)
        dst.parentFile?.mkdirs()
        qFile.copyTo(dst, overwrite = true)
        qFile.delete()
        context.getSharedPreferences("takkit_quarantine_meta", Context.MODE_PRIVATE)
            .edit().remove(entry.quarantinePath).apply()
        return true
    }

    fun deleteQuarantine(context: Context, entry: QuarantineEntry) {
        File(entry.quarantinePath).delete()
        context.getSharedPreferences("takkit_quarantine_meta", Context.MODE_PRIVATE)
            .edit().remove(entry.quarantinePath).apply()
    }

    private fun findCleanableTargets(context: Context): List<File> {
        val targets = mutableListOf<File>()

        context.cacheDir.listFiles()?.forEach { targets.add(it) }
        context.externalCacheDir?.listFiles()?.forEach { targets.add(it) }

        val ext = Environment.getExternalStorageDirectory()
        val thumbDirs = listOf(
            File(ext, "DCIM/.thumbnails"),
            File(ext, "Pictures/.thumbnails"),
            File(ext, "Movies/.thumbnails")
        )
        for (td in thumbDirs) {
            if (td.exists() && td.isDirectory) {
                td.listFiles()?.forEach { targets.add(it) }
            }
        }

        val scanRoots = listOf(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            File(ext, "Android/media/com.whatsapp/WhatsApp/Media"),
            File(ext, "Telegram")
        ).filter { it.exists() && it.isDirectory }

        val junkExts = setOf("tmp", "temp", "log", "bak", "cache", "part", "crdownload", "exo")
        val junkNames = setOf("thumbs.db", ".ds_store", "desktop.ini")
        var scanned = 0

        for (root in scanRoots) {
            val walk = root.walkTopDown().maxDepth(3).filter { it.isFile }
            for (f in walk) {
                if (scanned >= 800) break
                scanned++
                val extLower = f.extension.lowercase()
                val nameLower = f.name.lowercase()
                if (junkExts.contains(extLower) || junkNames.contains(nameLower)) {
                    targets.add(f)
                }
            }
        }

        return targets.distinctBy { it.absolutePath }
    }

    fun getStorageStats(context: Context): StorageStats {
        val stat = StatFs(Environment.getDataDirectory().path)
        val total = stat.totalBytes
        val free = stat.availableBytes
        val usedFraction = if (total > 0) ((total - free).toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f

        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val mem = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mem)

        val cleanables = findCleanableTargets(context)
        var cleanableBytes = 0L
        var cleanableCount = 0
        for (f in cleanables) {
            if (f.isDirectory) {
                cleanableBytes += dirSize(f)
                cleanableCount += f.walkTopDown().filter { it.isFile }.count().coerceAtLeast(1)
            } else if (f.exists()) {
                cleanableBytes += f.length()
                cleanableCount++
            }
        }

        return StorageStats(
            totalHuman = formatBytes(total),
            freeHuman = formatBytes(free),
            usedFraction = usedFraction,
            ramFreeHuman = formatBytes(mem.availMem),
            cacheHuman = formatBytes(cleanableBytes),
            cleanableCount = cleanableCount
        )
    }

    fun clearCache(context: Context): Pair<Int, String> {
        val cleanables = findCleanableTargets(context)
        var deletedCount = 0
        var freedBytes = 0L

        for (f in cleanables) {
            if (!f.exists()) continue
            val size = if (f.isDirectory) dirSize(f) else f.length()
            val filesInTarget = if (f.isDirectory) f.walkTopDown().filter { it.isFile }.count().coerceAtLeast(1) else 1
            if (f.deleteRecursively()) {
                deletedCount += filesInTarget
                freedBytes += size
            }
        }

        // Optimisation RAM légère en arrière-plan
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        am?.runningAppProcesses?.forEach { proc ->
            if (proc.processName != context.packageName &&
                proc.importance >= ActivityManager.RunningAppProcessInfo.IMPORTANCE_CACHED
            ) {
                runCatching { am.killBackgroundProcesses(proc.processName) }
            }
        }

        return deletedCount to formatBytes(freedBytes)
    }

    fun checkLinkSafety(rawUrl: String): Pair<Boolean, String> {
        val u = rawUrl.trim().lowercase()
        if (u.isEmpty()) return true to "Saisissez une URL à vérifier."
        val risky = u.startsWith("http://") || u.contains("phish") || u.contains("login-verify") ||
            u.contains("free-gift") || u.endsWith(".tk") || u.endsWith(".ru")
        return if (risky) {
            false to "Attention : lien suspect ou non chiffré détecté."
        } else {
            true to "Lien vérifié : aucune menace détectée."
        }
    }

    fun fetchVpnRegions(): List<String> {
        return try {
            val conn = (URL("$BASE_URL/api/takkit/vpn/config").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 5000
                readTimeout = 5000
            }
            if (conn.responseCode in 200..299) {
                val json = JSONObject(conn.inputStream.bufferedReader().readText())
                val arr = json.optJSONArray("regions")
                if (arr != null && arr.length() > 0) {
                    (0 until arr.length()).mapNotNull { arr.optString(it).takeIf { s -> s.isNotBlank() } }
                } else DEFAULT_VPN_REGIONS
            } else DEFAULT_VPN_REGIONS
        } catch (_: Exception) {
            DEFAULT_VPN_REGIONS
        }
    }

    fun fetchVpnConfig(email: String, region: String, killSwitch: Boolean): Result<VpnNodeConfig> {
        return try {
            val payload = JSONObject().apply {
                put("email", email)
                put("server", region)
                put("kill_switch", killSwitch)
            }
            val conn = (URL("$BASE_URL/api/takkit/vpn/config").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
                connectTimeout = 8000
                readTimeout = 8000
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray()) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.readText() ?: "{}"
            val json = JSONObject(text)
            if (code !in 200..299) {
                return Result.failure(Exception(json.optString("error", "Accès VPN refusé.")))
            }
            if (!json.optBoolean("configured", false)) {
                return Result.failure(Exception(json.optString("message", "Nœud VPN non configuré.")))
            }
            val rawWg = json.optString("wg_config", "")
            fun extractField(key: String): String {
                for (line in rawWg.lines()) {
                    val t = line.trim()
                    val idx = t.indexOf('=')
                    if (idx > 0 && t.substring(0, idx).trim().equals(key, ignoreCase = true)) {
                        return t.substring(idx + 1).trim()
                    }
                }
                return ""
            }

            val endpoint = json.optString("endpoint", "").ifBlank { extractField("Endpoint") }
            val pubKey = json.optString("public_key", "").ifBlank { extractField("PublicKey") }
            val privKey = json.optString("private_key", "").ifBlank { extractField("PrivateKey") }
            val clientAddr = json.optString("client_address", "").ifBlank { extractField("Address") }.ifBlank { "10.8.0.2/32" }
            val dns = json.optString("dns", "").ifBlank { extractField("DNS") }.ifBlank { "1.1.1.1, 9.9.9.9" }

            if (endpoint.isBlank() || pubKey.isBlank() || privKey.isBlank()) {
                return Result.failure(Exception("Clés WireGuard incomplètes pour ${region}."))
            }

            Result.success(
                VpnNodeConfig(
                    region = json.optString("region", region),
                    endpoint = endpoint,
                    publicKey = pubKey,
                    privateKey = privKey,
                    clientAddress = clientAddr,
                    dns = dns
                )
            )
        } catch (e: Exception) {
            Result.failure(Exception(e.message ?: "Erreur réseau VPN."))
        }
    }

    fun loadWallpaperBitmap(wallpaperUrl: String): ImageBitmap? {
        if (wallpaperUrl.isBlank()) return null
        return try {
            if (wallpaperUrl.startsWith("data:", ignoreCase = true)) {
                val base64Part = wallpaperUrl.substringAfter("base64,", "")
                if (base64Part.isBlank()) return null
                val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
            } else {
                val conn = (URL(wallpaperUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 6000
                    readTimeout = 6000
                }
                conn.inputStream.use { input ->
                    BitmapFactory.decodeStream(input)?.asImageBitmap()
                }
            }
        } catch (_: Exception) {
            null
        }
    }

    fun syncWithCloud(
        context: Context,
        email: String?,
        scannedCount: Int,
        threatsFound: Int,
        strictFirewall: Boolean,
        backgroundMode: Boolean
    ): CloudSyncResult {
        return try {
            val payload = JSONObject().apply {
                put("device_id", getDeviceId(context))
                put("email", email ?: "")
                put("platform", "android")
                put("app_version", "1.0.0")
                put("scanned_count", scannedCount)
                put("threats_found", threatsFound)
                put("strict_firewall", strictFirewall)
                put("background_mode", backgroundMode)
            }
            val conn = (URL("$BASE_URL/api/takkit/sync").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
                connectTimeout = 6000
                readTimeout = 6000
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray()) }
            if (conn.responseCode !in 200..299) {
                return CloudSyncResult(false, 0, null, null)
            }
            val json = JSONObject(conn.inputStream.bufferedReader().readText())
            val threatsCount = json.optInt("threats_count", 1)
            val wallpaperUrl = json.optJSONObject("theme")
                ?.optString("wallpaper_url", "")
                ?.trim()
                ?.takeIf { it.isNotBlank() }
            val subObj = json.optJSONObject("subscription")
            val sub = if (subObj != null && !email.isNullOrBlank()) {
                SubscriptionState(
                    active = subObj.optBoolean("active", false),
                    plan = subObj.optString("plan", "").ifBlank { null },
                    daysRemaining = subObj.optInt("days_remaining", 0),
                    email = subObj.optString("email", email)
                )
            } else null
            CloudSyncResult(true, threatsCount, sub, wallpaperUrl)
        } catch (_: Exception) {
            CloudSyncResult(false, 0, null, null)
        }
    }

    fun loginOrRegister(
        context: Context,
        email: String,
        password: String,
        mode: String
    ): Result<SubscriptionState> {
        return try {
            val payload = JSONObject().apply {
                put("email", email.trim().lowercase())
                put("password", password)
                put("mode", mode)
                put("device_id", getDeviceId(context))
                put("device_type", "mobile")
                put("platform", "android")
            }
            val conn = (URL("$BASE_URL/api/takkit/login").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
                connectTimeout = 8000
                readTimeout = 8000
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray()) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val json = JSONObject(stream?.bufferedReader()?.readText() ?: "{}")
            if (code !in 200..299) {
                return Result.failure(Exception(json.optString("error", "Identifiants invalides.")))
            }
            val subObj = json.optJSONObject("subscription")
            Result.success(
                SubscriptionState(
                    active = subObj?.optBoolean("active", false) ?: false,
                    plan = subObj?.optString("plan", "")?.ifBlank { null },
                    daysRemaining = subObj?.optInt("days_remaining", 0) ?: 0,
                    email = email.trim().lowercase()
                )
            )
        } catch (e: Exception) {
            Result.failure(Exception(e.message ?: "Erreur de connexion TonssBase."))
        }
    }

    private fun checkHashWithCloud(sha256: String): Boolean {
        if (sha256.isBlank()) return false
        return try {
            val conn = (URL("$BASE_URL/api/takkit/check-hash").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
                connectTimeout = 2500
                readTimeout = 2500
            }
            conn.outputStream.use { it.write("""{"sha256":"$sha256"}""".toByteArray()) }
            if (conn.responseCode in 200..299) {
                JSONObject(conn.inputStream.bufferedReader().readText()).optBoolean("malicious", false)
            } else false
        } catch (_: Exception) {
            false
        }
    }

    private fun submitScanReport(
        context: Context,
        email: String?,
        fullScan: Boolean,
        scannedCount: Int,
        alerts: List<ScanAlert>
    ) {
        try {
            val findingsArr = JSONArray()
            alerts.take(25).forEach { a ->
                findingsArr.put(JSONObject().apply {
                    put("name", a.title)
                    put("path", a.path ?: a.category)
                    put("threat_name", a.detail)
                    put("risk", a.severity)
                })
            }
            val payload = JSONObject().apply {
                put("device_id", getDeviceId(context))
                put("email", email ?: JSONObject.NULL)
                put("platform", "android")
                put("scan_mode", if (fullScan) "Complète" else "Rapide")
                put("target", "Android (Appareil)")
                put("scanned_count", scannedCount)
                put("threats_count", alerts.size)
                put("findings", findingsArr)
            }
            val conn = (URL("$BASE_URL/api/takkit/reports").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
                connectTimeout = 4000
                readTimeout = 4000
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray()) }
            conn.responseCode
        } catch (_: Exception) {
        }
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
                val n = input.read(buf)
                if (n > 0) String(buf, 0, n) else ""
            }
        } catch (_: Exception) {
            ""
        }
    }

    private fun dirSize(dir: File): Long {
        if (!dir.exists()) return 0L
        var sum = 0L
        dir.walkTopDown().maxDepth(3).filter { it.isFile }.forEach { sum += it.length() }
        return sum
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
