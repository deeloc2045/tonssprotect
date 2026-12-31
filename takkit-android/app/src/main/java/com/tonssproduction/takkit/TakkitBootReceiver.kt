package com.tonssproduction.takkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class TakkitBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val prefs = context.getSharedPreferences("takkit_prefs", Context.MODE_PRIVATE)
            if (prefs.getBoolean("bg_protection", true)) {
                TakkitProtectionService.start(context.applicationContext)
            }
        }
    }
}
