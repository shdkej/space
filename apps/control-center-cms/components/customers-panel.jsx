"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Seoul"
});

export function CustomersPanel() {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError(false);
    async function load() {
      try {
        const response = await fetch(`/api/customers?page=${page}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    load();
    return () => controller.abort();
  }, [page, version]);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>유저 목록</CardTitle>
        <Button variant="outline" size="sm" onClick={() => setVersion(v => v + 1)}>
          <RefreshCw /> 새로고침
        </Button>
      </CardHeader>
      <CardContent>
        {error ? <p role="alert">고객 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>
          : !result ? <p role="status">목록을 불러오는 중입니다.</p>
          : result.customers.length === 0 ? <p>표시할 유저가 없습니다.</p>
          : <div className="overflow-x-auto">
              <table aria-label="유저 목록" className="w-full text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>{["서비스", "이름", "이메일", "신청 상태", "등록일"].map(label =>
                    <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium" key={label}>{label}</th>)}</tr>
                </thead>
                <tbody>{result.customers.map(customer => (
                  <tr key={customer.id} className="border-b last:border-0">
                    <td className="px-3 py-3">{customer.app_id || "미분류"}</td>
                    <td className="px-3 py-3">{customer.name || "—"}</td>
                    <td className="break-all px-3 py-3">{customer.email || "—"}</td>
                    <td className="min-w-32 px-3 py-3">{customer.status || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-3">{customer.created_at ? dateFormat.format(new Date(customer.created_at)) : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
        {(page > 1 || result?.hasNext) && (
          <nav aria-label="유저 목록 페이지" className="mt-4 flex items-center justify-end gap-3 text-sm">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>이전</Button>
            <span>{page}페이지</span>
            <Button size="sm" variant="outline" disabled={!result?.hasNext} onClick={() => setPage(p => p + 1)}>다음</Button>
          </nav>
        )}
      </CardContent>
    </Card>
  );
}
