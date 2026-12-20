package dev.starborn.companion;

import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/** Only companion replies are submitted. Keep one utterance active on the UI thread. */
@CapacitorPlugin(name = "StarVoice")
public class StarVoicePlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech engine;
    private PluginCall active;
    private boolean ready;
    private final java.util.List<Voice> installed = new java.util.ArrayList<>();
    private int selected;
    private int generation;
    private final Runnable timeout = () -> {
        if (!ready) shutdown();
        finish(false);
    };

    @PluginMethod
    public void speak(PluginCall call) {
        main.post(() -> {
            finish(true);
            active = call;
            main.postDelayed(timeout, 5000);
            try {
                if (ready) play();
                else if (engine == null) {
                    int token = ++generation;
                    engine = new TextToSpeech(getContext().getApplicationContext(),
                        status -> main.post(() -> initialise(token, status)));
                }
            } catch (RuntimeException ex) { finish(false); }
        });
    }

    private void initialise(int token, int status) {
        if (generation != token) return;
        try {
            if (status == TextToSpeech.SUCCESS && engine.setLanguage(Locale.ENGLISH) >= 0) {
                installed.clear();
                selected = 0;
                Voice preferred = engine.getVoice();
                if (score(preferred) >= 0) installed.add(preferred);
                java.util.Set<Voice> voices = engine.getVoices();
                if (voices != null) {
                    for (Voice candidate : voices) {
                        if (score(candidate) >= 0 && !candidate.equals(preferred)) installed.add(candidate);
                    }
                }
                installed.sort((left, right) -> Integer.compare(score(right), score(left)));
                while (!installed.isEmpty() && engine.setVoice(installed.get(0)) != TextToSpeech.SUCCESS) installed.remove(0);
                if (!installed.isEmpty()) {
                    engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        public void onStart(String id) {
                            main.post(() -> {
                                if (!matches(id)) return;
                                main.removeCallbacks(timeout);
                                main.postDelayed(timeout, 60000);
                                JSObject event = new JSObject();
                                event.put("id", id);
                                event.put("count", installed.size());
                                event.put("index", selected);
                                notifyListeners("started", event);
                            });
                        }
                        public void onDone(String id) { main.post(() -> { if (matches(id)) finish(true); }); }
                        public void onError(String id) { main.post(() -> { if (matches(id)) finish(false); }); }
                    });
                    ready = true;
                    if (active != null) play();
                    return;
                }
            }
        } catch (RuntimeException ignored) { /* An unavailable engine uses the web fallback. */ }
        shutdown();
        finish(false);
    }

    // Rank installed English voices by quality. Break ties with the phone locale.
    private int score(Voice voice) {
        if (voice == null || voice.isNetworkConnectionRequired() ||
                !"en".equals(voice.getLocale().getLanguage()) ||
                (voice.getFeatures() != null && voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) return -1;
        String country = voice.getLocale().getCountry();
        int preference = !country.isEmpty() && country.equals(Locale.getDefault().getCountry()) ? 2 :
                ("AU".equals(country) ? 1 : 0);
        return voice.getQuality() * 3 + preference;
    }

    private boolean matches(String id) {
        return active != null && id.equals(active.getString("id"));
    }

    private void play() {
        if (active.getBoolean("next", false) && installed.size() > 1) {
            int next = (selected + 1) % installed.size();
            if (engine.setVoice(installed.get(next)) == TextToSpeech.SUCCESS) selected = next;
        }
        engine.setPitch(active.getFloat("pitch", 1f));
        engine.setSpeechRate(active.getFloat("rate", 1f));
        if (engine.speak(active.getString("text"), TextToSpeech.QUEUE_FLUSH, null,
                active.getString("id")) != TextToSpeech.SUCCESS) finish(false);
    }

    private void finish(boolean ok) {
        main.removeCallbacks(timeout);
        if (active == null) return;
        PluginCall call = active;
        active = null;
        if (ready) engine.stop();
        if (ok) call.resolve();
        else call.reject("Device voice unavailable");
    }

    private void shutdown() {
        generation++;
        ready = false;
        if (engine != null) engine.shutdown();
        engine = null;
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> { finish(true); call.resolve(); });
    }

    @Override protected void handleOnPause() { finish(true); }
    @Override protected void handleOnDestroy() { finish(true); shutdown(); }
}
