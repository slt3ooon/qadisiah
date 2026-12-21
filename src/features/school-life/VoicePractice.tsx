import { useEffect, useRef, useState } from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { controlClass } from './ScheduleEditor';

interface RecognitionResult {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionBrowser = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function speechWords(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{Mark}/gu, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ـ/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim().split(/\s+/).filter(Boolean);
}

function matchWords(phrase: string, transcript: string) {
  const target = speechWords(phrase);
  const actual = speechWords(transcript);
  if (!target.length || !actual.length) return null;
  let previous = Array.from({ length: actual.length + 1 }, (_, i) => i);
  target.forEach((word, i) => {
    const row = [i + 1];
    actual.forEach((heard, j) => {
      row.push(Math.min(row[j] + 1, previous[j + 1] + 1, previous[j] + (word === heard ? 0 : 1)));
    });
    previous = row;
  });
  return Math.round((1 - previous[actual.length] / Math.max(target.length, actual.length)) * 100);
}

export default function VoicePractice() {
  const recognition = useRef<Recognition | null>(null);
  const [phrase, setPhrase] = useState('');
  const [lang, setLang] = useState('ar-SA');
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const [transcript, setTranscript] = useState('');
  const score = matchWords(phrase, transcript);
  const windowVoice = window as RecognitionBrowser;
  const Engine = windowVoice.SpeechRecognition ?? windowVoice.webkitSpeechRecognition;

  useEffect(() => () => { recognition.current?.abort(); }, []);

  function listen() {
    if (!Engine || listening) return;
    setNotice('');
    setTranscript('');
    const active = new Engine();
    recognition.current = active;
    active.lang = lang;
    active.interimResults = false;
    active.continuous = false;
    active.onresult = (event) => {
      const final = event.results[event.results.length - 1]?.[0]?.transcript ?? '';
      setTranscript(final.slice(0, 1000));
    };
    active.onend = () => { recognition.current = null; setListening(false); };
    active.onerror = () => setNotice('تعذّر التعرّف على الكلام. تحقق من إذن الميكروفون وحاول مرة أخرى.');
    try {
      setListening(true);
      active.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setNotice('تعذّر تشغيل الميكروفون.');
    }
  }

  function speak() {
    if (!('speechSynthesis' in window) || !phrase.trim()) return;
    const utterance = new SpeechSynthesisUtterance(phrase.trim());
    utterance.lang = lang;
    utterance.rate = 0.85;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  return (
    <details className="rounded-xl border bg-card p-4">
      <summary className="w-fit cursor-pointer font-bold">تدريب النطق والقراءة</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-sm leading-6 text-muted-foreground">اكتب عبارة قصيرة من الدرس، استمع إليها، ثم جرّب قراءتها. عند استخدام الميكروفون يعالج التعرّف على الكلام مزوّد المتصفح، ولا يحتفظ كشوفي بالصوت.</p>
        <label className="grid gap-1 text-sm font-semibold">اللغة
          <select className={controlClass + ' max-w-sm'} value={lang} disabled={listening} onChange={(event) => {
            setLang(event.target.value);
            setTranscript('');
          }}>
            <option value="ar-SA">العربية</option><option value="en-US">الإنجليزية</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">عبارة التدريب
          <Input dir="auto" value={phrase} maxLength={180} disabled={listening} onChange={(event) => {
            setPhrase(event.target.value);
            setTranscript('');
          }} />
        </label>
        <div className="flex flex-wrap gap-2">
          {'speechSynthesis' in window && <Button type="button" variant="outline" disabled={!phrase.trim() || listening} onClick={speak}><Volume2 aria-hidden="true" /> استمع</Button>}
          {Engine && <Button type="button" disabled={!phrase.trim()} onClick={() => listening ? recognition.current?.stop() : listen()}>
            <Mic aria-hidden="true" /> {listening ? 'إيقاف الاستماع' : 'تدرّب بالميكروفون'}
          </Button>}
        </div>
        {!Engine && <p className="text-sm text-muted-foreground">التعرّف على النطق غير متاح في هذا المتصفح.</p>}
        {notice && <p role="alert" className="text-sm text-destructive">{notice}</p>}
        {transcript && <div role="status" className="grid gap-1 rounded-lg bg-muted p-3 text-sm">
          <p>ما تعرّف عليه المتصفح: <bdi>{transcript}</bdi></p>
          {score !== null && <p>مطابقة الكلمات: {score.toLocaleString('ar-SA')}٪</p>}
        </div>}
      </div>
    </details>
  );
}
