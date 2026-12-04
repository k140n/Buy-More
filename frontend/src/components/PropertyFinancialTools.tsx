"use client";

import { useState } from "react";
import { Calculator, Landmark } from "lucide-react";
import { formatINR } from "@/lib/i18n";

export function PropertyFinancialTools({ priceInr }: { priceInr: number }) {
  const [downPaymentPct, setDownPaymentPct] = useState(20);
  const [interestRate, setInterestRate] = useState(8.5);
  const [tenureYears, setTenureYears] = useState(20);

  const loanAmount = Math.max(0, priceInr * (1 - downPaymentPct / 100));
  const monthlyRate = interestRate / 12 / 100;
  const months = tenureYears * 12;
  const emi =
    monthlyRate > 0
      ? (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, months)) /
        (Math.pow(1 + monthlyRate, months) - 1)
      : loanAmount / months;

  // Indicative Kerala Stamp Duty (8%) + Registration (2%) estimate
  const estStampDuty = Math.round(priceInr * 0.08);
  const estRegFee = Math.round(priceInr * 0.02);

  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-display font-semibold text-lg flex items-center gap-2">
          <Calculator className="w-5 h-5 text-[#0B5D47]" />
          Home Loan EMI &amp; Kerala Registration Estimator
        </h2>
        <span className="text-[11px] text-[#64748B]">Indicative figures for planning</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>Down Payment ({downPaymentPct}%)</span>
              <span className="text-[#0B5D47]">{formatINR((priceInr * downPaymentPct) / 100)}</span>
            </div>
            <input
              type="range"
              min={10}
              max={60}
              step={5}
              value={downPaymentPct}
              onChange={(e) => setDownPaymentPct(Number(e.target.value))}
              className="w-full accent-[#0B5D47]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>Interest Rate ({interestRate.toFixed(1)}% p.a.)</span>
              <span className="text-[#0B5D47]">SBI / HDFC / Federal</span>
            </div>
            <input
              type="range"
              min={7}
              max={12}
              step={0.1}
              value={interestRate}
              onChange={(e) => setInterestRate(Number(e.target.value))}
              className="w-full accent-[#0B5D47]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>Loan Tenure ({tenureYears} Years)</span>
              <span className="text-[#0B5D47]">{months} Months</span>
            </div>
            <input
              type="range"
              min={5}
              max={30}
              step={1}
              value={tenureYears}
              onChange={(e) => setTenureYears(Number(e.target.value))}
              className="w-full accent-[#0B5D47]"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#0B5D47]/20">
            <div className="text-xs font-semibold text-[#0B5D47]">Estimated Monthly EMI</div>
            <div className="font-display text-2xl font-bold text-[#074434] mt-0.5">
              ₹{Math.round(emi).toLocaleString("en-IN")} / mo
            </div>
            <div className="text-[11px] text-[#475569] mt-1">
              Loan Principal: {formatINR(loanAmount)}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5 text-xs">
            <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-[#C88A24]" />
              Kerala Govt. Charges Estimate
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>Stamp Duty (~8%):</span>
              <span className="font-semibold text-[#0F172A]">{formatINR(estStampDuty)}</span>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>Registration Fee (~2%):</span>
              <span className="font-semibold text-[#0F172A]">{formatINR(estRegFee)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

