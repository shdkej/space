"use client";

import { useEffect, useState } from "react";
import { RefreshCw, UserRound } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Seoul"
});

function registeredDate(customer) {
  return customer.created_at ? dateFormat.format(new Date(customer.created_at)) : "—";
}

function CustomerIdentity({ customer }) {
  return <div className="min-w-0">
    <p className="roster-email">{customer.email ? customer.email.split(/(?=@)/).map((part, index) =>
      <span key={index}>{index > 0 && <wbr />}{part}</span>) : "이메일 미제공"}</p>
    <p className="mt-0.5 text-xs text-muted-foreground">{customer.name || "이름 미제공"}</p>
  </div>;
}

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
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b">
        <div className="flex items-center gap-2">
          <CardTitle>등록 내역</CardTitle>
          {result && <span className="roster-count" aria-label={`현재 페이지 ${result.customers.length}명`}>{result.customers.length}명</span>}
        </div>
        <Button variant="outline" size="sm" onClick={() => setVersion(v => v + 1)} aria-label="새로고침">
          <RefreshCw size={15} /><span className="hidden sm:inline">새로고침</span>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {error ? <p className="roster-message" role="alert">고객 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>
          : !result ? <p className="roster-message" role="status">목록을 불러오는 중입니다.</p>
          : result.customers.length === 0 ? <p className="roster-message">표시할 유저가 없습니다.</p>
          : <>
            <ul aria-label="유저 목록" className="divide-y md:hidden">
              {result.customers.map(customer => (
                <li key={customer.id} className="roster-row">
                  <span className="roster-avatar" aria-hidden="true"><UserRound size={17} /></span>
                  <div className="min-w-0">
                    <CustomerIdentity customer={customer} />
                    <p className="roster-purpose">{customer.status || "상태 미기록"}</p>
                    <div className="roster-meta"><span className="roster-service">{customer.app_id || "미분류"}</span>
                      <span>등록 {registeredDate(customer)}</span></div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <Table aria-label="유저 목록">
                <TableHeader className="bg-muted/60"><TableRow>
                  {["유저", "서비스", "신청 상태", "등록일"].map(label => <TableHead key={label} scope="col" className="px-4">{label}</TableHead>)}
                </TableRow></TableHeader>
                <TableBody>{result.customers.map(customer => (
                  <TableRow key={customer.id}>
                    <TableCell className="px-4 py-3"><div className="flex items-center gap-3">
                      <span className="roster-avatar" aria-hidden="true"><UserRound size={16} /></span><CustomerIdentity customer={customer} />
                    </div></TableCell>
                    <TableCell className="px-4"><span className="roster-service">{customer.app_id || "미분류"}</span></TableCell>
                    <TableCell className="max-w-xs break-keep px-4">{customer.status || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap px-4 tabular-nums text-muted-foreground">{registeredDate(customer)}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div></>}
        {(page > 1 || result?.hasNext) && (
          <nav aria-label="유저 목록 페이지" className="flex items-center justify-end gap-3 border-t p-3 text-sm">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>이전</Button>
            <span>{page}페이지</span>
            <Button size="sm" variant="outline" disabled={!result?.hasNext} onClick={() => setPage(p => p + 1)}>다음</Button>
          </nav>
        )}
      </CardContent>
    </Card>
  );
}
