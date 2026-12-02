"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function PaymentStatusRefresh() {
  const router = useRouter();

  useEffect(() => {
    const deadline = Date.now() + 30_000;
    const interval = window.setInterval(() => {
      if (Date.now() >= deadline) {
        window.clearInterval(interval);
        return;
      }
      router.refresh();
    }, 2_500);

    return () => window.clearInterval(interval);
  }, [router]);

  return null;
}
