"use client";

import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { cash, type OrderData } from "@/lib/order";
import { shortDate } from "@/lib/quote";

export function InvoicePrint({ order, client, project }: { order: OrderData; client: string; project: string }) {
  const { t } = useLanguage();
  const o = t.order;
  const inv = order.invoice!;
  const c = order.currency;
  useEffect(() => {
    const timer = setTimeout(() => window.print(), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 bg-white p-10 text-[#2c2c2c] print:p-0">
      <header className="flex items-start justify-between">
        <div>
          <p className="font-display text-2xl font-semibold">Artsome Creations</p>
          <p className="text-sm text-[#6b6560]">{o.invoice.replace("{no}", inv.no)} · {shortDate(inv.date.slice(0, 10))}</p>
        </div>
        <button type="button" onClick={() => window.print()} className="btn-ghost print:hidden">{o.downloadPdf}</button>
      </header>
      <p className="text-sm">
        <span className="text-[#6b6560]">{o.billedTo}</span> <b>{client}</b> · {project} · {order.code}
      </p>
      <table className="w-full text-sm">
        <tbody className="[&_td]:border-b [&_td]:border-[#ddd4cc] [&_td]:py-2.5">
          {inv.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.service} · {l.qty} {Number(l.qty) === 1 ? t.quote.unitOne[l.unit] : t.quote.unit[l.unit]}</td>
              <td className="text-right whitespace-nowrap tabular-nums">{cash(l.amount, c)}</td>
            </tr>
          ))}
          {Number(inv.discount) > 0 ? <tr><td>{o.discount}</td><td className="text-right whitespace-nowrap tabular-nums">− {cash(inv.discount, c)}</td></tr> : null}
          {Number(inv.rush) > 0 ? <tr><td>{o.rush}</td><td className="text-right whitespace-nowrap tabular-nums">{cash(inv.rush, c)}</td></tr> : null}
          <tr className="font-semibold"><td>{o.total}</td><td className="text-right whitespace-nowrap tabular-nums">{cash(order.total, c)}</td></tr>
          {inv.paid.map((p, i) => (
            <tr key={`p${i}`}>
              <td>{o.paidLine.replace("{date}", shortDate(p.date.slice(0, 10))).replace("{method}", p.method ?? "").replace("{tid}", p.tid ?? "")}</td>
              <td className="text-right whitespace-nowrap tabular-nums">{cash(p.amount, c)}</td>
            </tr>
          ))}
          <tr className="font-semibold"><td>{o.balance}</td><td className="text-right whitespace-nowrap tabular-nums">{cash(inv.balance, c)}</td></tr>
        </tbody>
      </table>
      <p className="text-xs text-[#6b6560]">{o.invoiceNote}</p>
    </main>
  );
}
