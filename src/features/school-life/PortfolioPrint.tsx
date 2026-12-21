import { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSchoolIdentity } from './SchoolIdentity';
import { coverage, criteria } from './portfolio';
import type { PortfolioEntry } from './api';
import './portfolio-print.css';

const number = (n: number) => n.toLocaleString('ar-SA');

export function PortfolioPrint({entries, year}: {entries: PortfolioEntry[]; year: string}) {
  const [printing, setPrinting] = useState(false);
  const {identity, profile} = useSchoolIdentity();
  const shared = entries.filter(e=>e.shared);
  const {counts, covered} = coverage(shared);
  useEffect(()=>{
    if (!printing) return;
    const reset = () => setPrinting(false);
    window.addEventListener('afterprint', reset);
    return () => window.removeEventListener('afterprint', reset);
  },[printing]);
  if (!shared.length) return null;
  return <>
    <Button variant="outline" disabled={printing} onClick={()=>{
      flushSync(()=>setPrinting(true));
      try { window.print(); } catch { setPrinting(false); }
    }}><Printer aria-hidden="true" className="size-4" />طباعة كل الشواهد المشاركة ({number(shared.length)})</Button>
    {printing && createPortal(
      <article dir="rtl" className="portfolio-print">
        <header>
          <img src={identity.mark} alt="" width="62" height="62" />
          <div><b>{profile?.schoolName ?? identity.name}</b><h1>ملف الإنجاز المهني</h1></div>
          <div>{year}<br />{shared[0].teacherName}</div>
        </header>
        <h2>تغطية المعايير · {number(covered)} من ١١</h2>
        <table>
          <thead><tr><th>م</th><th>المعيار</th><th>عدد الشواهد المشاركة</th></tr></thead>
          <tbody>{criteria.map((label,i)=><tr key={label}>
            <td>{number(i+1)}</td><td>{label}</td><td>{number(counts[i])}</td>
          </tr>)}</tbody>
        </table>
        <h2>الشواهد المشاركة · {number(shared.length)}</h2>
        {shared.map(e=><section key={e.id}>
          <h3>{e.title}</h3>
          <small>{new Date(e.createdAt).toLocaleDateString('ar-SA', {timeZone:'Asia/Riyadh'})} · أرقام المعايير {e.criteria.map(number).join('، ')}</small>
          <p>{e.summary}</p>
        </section>)}
      </article>, document.body)}
  </>;
}
