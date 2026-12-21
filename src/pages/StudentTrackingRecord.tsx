import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { Seo } from "@/components/Seo";
import { Button } from "@/components/ui/button";
import { CalendarCheck, ClipboardList, Bell, ShieldCheck, FileSpreadsheet, Users } from "lucide-react";

const items = [
  { icon: CalendarCheck, title: "كشف الحضور والغياب", text: "سجّل حضور الطلاب وغيابهم وتأخرهم يوميًا من شبكة واحدة، مع نسبة حضور محسوبة تلقائيًا." },
  { icon: ClipboardList, title: "الدرجات والملاحظات", text: "أدخل درجات بنود كل مادة، وأضف ملاحظات لطالب أو لعدة طلاب دفعة واحدة مع سجل بكل تعديل." },
  { icon: Bell, title: "تنبيهات فورية للطالب", text: "يصل للطالب تنبيه عند تسجيل غياب أو تأخر أو تغيير في الدرجة." },
  { icon: FileSpreadsheet, title: "تصدير إلى Excel", text: "صدّر كشوف الحضور لأي فصل وأي شهر بضغطة زر." },
  { icon: Users, title: "كل معلم يرى فصوله", text: "يرى المعلم الفصول المسندة إليه فقط، ويتابع المدير المدرسة كاملة." },
  { icon: ShieldCheck, title: "بيانات محمية", text: "بيانات كل مدرسة منفصلة، ولا يطّلع عليها إلا منسوبوها حسب صلاحياتهم." },
];

const StudentTrackingRecord = () => (
  <div className="min-h-screen bg-background" dir="rtl">
    <Seo
      title="سجل متابعة الطلاب الإلكتروني | كشوفي"
      description="سجل متابعة الطلاب إلكترونيًا: الحضور والغياب والدرجات والملاحظات في مكان واحد للمعلم والمدير، مع تنبيهات للطالب وتصدير Excel."
      path="/student-tracking-record"
    />
    <Header />
    <main className="container max-w-5xl py-12 sm:py-20">
      <section className="text-center mb-14">
        <h1 className="text-3xl sm:text-5xl font-extrabold text-foreground mb-4">سجل متابعة الطلاب الإلكتروني</h1>
        <p className="text-muted-foreground text-lg max-w-2xl mx-auto leading-relaxed">
          بدل الدفاتر الورقية، يجمع كشوفي سجل متابعة كل طالب — حضوره، غيابه، درجاته وملاحظات معلميه — في سجل رقمي واحد يصل إليه المعلم والمدير من أي جهاز.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Button asChild size="lg"><Link to="/auth">ابدأ الآن</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/">تعرّف على كشوفي</Link></Button>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-foreground mb-6">ماذا يتضمن سجل المتابعة؟</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <article key={it.title} className="rounded-2xl border bg-card p-6">
              <it.icon className="h-8 w-8 text-primary mb-3" />
              <h3 className="font-bold text-foreground mb-2">{it.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{it.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-14 rounded-2xl bg-muted/40 p-8">
        <h2 className="text-2xl font-bold text-foreground mb-3">لمن هذا السجل؟</h2>
        <ul className="space-y-2 text-muted-foreground leading-relaxed list-disc pr-5">
          <li><strong className="text-foreground">المعلم:</strong> يرصد الحضور والدرجات لفصوله ويتابع تقدم كل طالب.</li>
          <li><strong className="text-foreground">المدير والوكيل:</strong> يتابعون المدرسة كاملة ويديرون المعلمين والطلاب.</li>
          <li><strong className="text-foreground">الطالب:</strong> يطّلع على حضوره ودرجاته وتنبيهاته من حسابه.</li>
        </ul>
      </section>
    </main>
  </div>
);

export default StudentTrackingRecord;
