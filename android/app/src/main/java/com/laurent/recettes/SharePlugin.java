package com.laurent.recettes;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import androidx.core.content.FileProvider;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * Cible de partage Android : « Partager → Recettes » depuis Chrome, Pinterest,
 * Instagram, la galerie… Le texte (lien) ou l'image partagé est transmis à
 * l'app web, qui lance l'import (même principe que My Recipe Box).
 */
@CapacitorPlugin(name = "SharePlugin")
public class SharePlugin extends Plugin {

    private JSObject pending = null;

    @Override
    public void load() {
        pending = readIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        JSObject data = readIntent(intent);
        if (data != null) {
            pending = null;
            notifyListeners("shared", data, true);
        }
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject out = pending != null ? pending : new JSObject();
        pending = null;
        call.resolve(out);
    }

    /** Partage d'une recette en texte (WhatsApp, SMS, e-mail…). */
    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        String title = call.getString("title");
        if (title != null) send.putExtra(Intent.EXTRA_SUBJECT, title);
        getActivity().startActivity(Intent.createChooser(send, "Partager la recette"));
        call.resolve();
    }

    /** Partage d'une fiche-image (JPEG en data URL) avec le texte complet. */
    @PluginMethod
    public void shareImage(PluginCall call) {
        String data = call.getString("image", "");
        int comma = data.indexOf(',');
        if (comma < 0) { call.reject("Image manquante"); return; }
        try {
            byte[] bytes = Base64.decode(data.substring(comma + 1), Base64.DEFAULT);
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, "recette.jpg");
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/jpeg");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            String text = call.getString("text");
            if (text != null) send.putExtra(Intent.EXTRA_TEXT, text);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, "Partager la recette"));
            call.resolve();
        } catch (Exception e) {
            call.reject("Partage impossible", e);
        }
    }

    private JSObject readIntent(Intent intent) {
        if (intent == null) return null;
        // Raccourci « Idée rapide » (appui long sur l'icône de l'app).
        if ("com.laurent.recettes.QUICK".equals(intent.getAction())) {
            JSObject q = new JSObject();
            q.put("action", "quick");
            intent.setAction(Intent.ACTION_MAIN);
            return q;
        }
        // Lien direct recettes://fiche?id=<id>[&fav=1] (message Telegram, page web).
        if (Intent.ACTION_VIEW.equals(intent.getAction())) {
            Uri link = intent.getData();
            intent.setAction(Intent.ACTION_MAIN);
            if (link == null || !"recettes".equals(link.getScheme()) || !"fiche".equals(link.getHost())) return null;
            String id = link.getQueryParameter("id");
            if (id == null || id.isEmpty()) return null;
            JSObject d = new JSObject();
            d.put("action", "open");
            d.put("id", id);
            d.put("fav", "1".equals(link.getQueryParameter("fav")));
            return d;
        }
        if (!Intent.ACTION_SEND.equals(intent.getAction())) return null;
        JSObject data = new JSObject();
        String type = intent.getType() == null ? "" : intent.getType();
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (text != null) data.put("text", text);
        if (subject != null) data.put("subject", subject);
        if (type.startsWith("image/")) {
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            String img = readImage(uri, type);
            if (img != null) data.put("image", img);
        }
        // Consommé : une rotation d'écran ne relance pas l'import.
        intent.setAction(Intent.ACTION_MAIN);
        return data.length() > 0 ? data : null;
    }

    private String readImage(Uri uri, String type) {
        if (uri == null) return null;
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n, total = 0;
            while ((n = in.read(b)) > 0) {
                total += n;
                if (total > 15 * 1024 * 1024) return null;
                buf.write(b, 0, n);
            }
            return "data:" + type + ";base64," + Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }
}
