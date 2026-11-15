"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Calculator,
  Copy,
  Download,
  Link2,
  MonitorUp,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  getBreakEvenScenarios,
  getCalculatorInsights,
  getCompoundGrowthTimeline,
  getDtiAffordabilityScenarios,
  getLoanAmortizationSchedule,
  getSavingsGoalTimeline,
  runCalculator,
  type ResultRow,
} from "@/lib/calculations";
import {
  trackEvent,
} from "@/lib/analytics";
import type {
  CalculatorId,
} from "@/lib/types";
import {
  CurrencyOption,
  INVOICE_AFRICAN_PRIORITY,
  INVOICE_LOCAL_CURRENCIES,
  ResultList,
  TOOL_SESSION_DEFAULT_ID,
  ToolHeading,
  ToolSessionControls,
  copyTextToClipboard,
  decodeBase64Url,
  downloadCsv,
  encodeBase64Url,
  formatCurrencyWithCode,
  formatNumericValue,
  mergeCurrencyOptions,
  safeNumberValue,
  useToolSession,
} from "./shared";

interface CalculatorField {
  name: string;
  label: string;
  type?: "number" | "text" | "select" | "date";
  min?: number;
  step?: number;
  defaultValue: string;
  helper?: string;
  options?: Array<{ label: string; value: string }>;
}

const calculatorFields: Record<CalculatorId, CalculatorField[]> = {
  "loan-emi-calculator": [
    {
      name: "principal",
      label: "Loan amount (USD)",
      defaultValue: "100000",
      min: 0,
      step: 100,
      type: "number",
      helper: "Total amount borrowed.",
    },
    {
      name: "annualRate",
      label: "Annual interest rate (%)",
      defaultValue: "8.5",
      min: 0,
      step: 0.1,
      type: "number",
      helper: "Nominal yearly rate from your lender.",
    },
    { name: "months", label: "Loan tenure (months)", defaultValue: "60", min: 1, step: 1, type: "number" },
  ],
  "auto-loan-calculator": [
    {
      name: "vehiclePrice",
      label: "Vehicle price (USD)",
      defaultValue: "42000",
      min: 0,
      step: 100,
      type: "number",
    },
    {
      name: "downPayment",
      label: "Down payment (USD)",
      defaultValue: "5000",
      min: 0,
      step: 50,
      type: "number",
    },
    {
      name: "tradeInValue",
      label: "Trade-in value (USD)",
      defaultValue: "3000",
      min: 0,
      step: 50,
      type: "number",
    },
    {
      name: "salesTaxRate",
      label: "Sales tax (%)",
      defaultValue: "7.5",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "dealerFees",
      label: "Dealer fees (USD)",
      defaultValue: "1200",
      min: 0,
      step: 10,
      type: "number",
    },
    {
      name: "annualRate",
      label: "APR (%)",
      defaultValue: "6.2",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "months",
      label: "Loan term",
      defaultValue: "60",
      type: "select",
      options: [
        { label: "36 months", value: "36" },
        { label: "48 months", value: "48" },
        { label: "60 months", value: "60" },
        { label: "72 months", value: "72" },
        { label: "84 months", value: "84" },
      ],
    },
  ],
  "refinance-calculator": [
    {
      name: "currentBalance",
      label: "Current loan balance (USD)",
      defaultValue: "320000",
      min: 0,
      step: 100,
      type: "number",
    },
    {
      name: "currentRate",
      label: "Current interest rate (%)",
      defaultValue: "7.1",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "remainingMonths",
      label: "Remaining term (months)",
      defaultValue: "324",
      min: 1,
      step: 1,
      type: "number",
    },
    {
      name: "newRate",
      label: "New refinance rate (%)",
      defaultValue: "5.9",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "newMonths",
      label: "New term",
      defaultValue: "360",
      type: "select",
      options: [
        { label: "120 months", value: "120" },
        { label: "180 months", value: "180" },
        { label: "240 months", value: "240" },
        { label: "300 months", value: "300" },
        { label: "360 months", value: "360" },
      ],
    },
    {
      name: "closingCosts",
      label: "Closing costs (USD)",
      defaultValue: "6500",
      min: 0,
      step: 50,
      type: "number",
    },
    {
      name: "cashOutAmount",
      label: "Cash-out amount (USD)",
      defaultValue: "0",
      min: 0,
      step: 100,
      type: "number",
    },
    {
      name: "rollClosingCosts",
      label: "Roll closing costs into new loan",
      defaultValue: "yes",
      type: "select",
      options: [
        { label: "Yes (finance costs)", value: "yes" },
        { label: "No (pay upfront)", value: "no" },
      ],
    },
  ] satisfies CalculatorField[],
  "mortgage-calculator": [
    {
      name: "homePrice",
      label: "Home price (USD)",
      defaultValue: "450000",
      min: 0,
      step: 1000,
      type: "number",
    },
    {
      name: "downPayment",
      label: "Down payment (USD)",
      defaultValue: "90000",
      min: 0,
      step: 500,
      type: "number",
    },
    { name: "annualRate", label: "Interest rate (%)", defaultValue: "6.5", min: 0, step: 0.1, type: "number" },
    { name: "years", label: "Loan term (years)", defaultValue: "30", min: 1, step: 1, type: "number" },
    {
      name: "annualPropertyTaxRate",
      label: "Property tax rate (%)",
      defaultValue: "1.2",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "annualHomeInsurance",
      label: "Annual home insurance (USD)",
      defaultValue: "1800",
      min: 0,
      step: 50,
      type: "number",
    },
    { name: "monthlyHoa", label: "Monthly HOA (USD)", defaultValue: "0", min: 0, step: 10, type: "number" },
  ],
  "debt-to-income-calculator": [
    {
      name: "grossMonthlyIncome",
      label: "Gross monthly income (USD)",
      defaultValue: "8500",
      min: 0,
      step: 50,
      type: "number",
      helper: "Income before tax, from salary/wages.",
    },
    {
      name: "coBorrowerMonthlyIncome",
      label: "Co-borrower monthly income (USD)",
      defaultValue: "0",
      min: 0,
      step: 50,
      type: "number",
    },
    {
      name: "otherMonthlyIncome",
      label: "Other recurring income (USD)",
      defaultValue: "0",
      min: 0,
      step: 50,
      type: "number",
      helper: "Only include reliable income you can document.",
    },
    {
      name: "monthlyHousingPayment",
      label: "Housing payment - rent/mortgage P&I (USD)",
      defaultValue: "2200",
      min: 0,
      step: 10,
      type: "number",
    },
    {
      name: "monthlyPropertyTax",
      label: "Monthly property tax (USD)",
      defaultValue: "350",
      min: 0,
      step: 10,
      type: "number",
    },
    {
      name: "monthlyInsuranceHoa",
      label: "Monthly insurance + HOA (USD)",
      defaultValue: "210",
      min: 0,
      step: 10,
      type: "number",
    },
    { name: "monthlyCarPayment", label: "Monthly car loans (USD)", defaultValue: "450", min: 0, step: 10, type: "number" },
    {
      name: "monthlyStudentLoanPayment",
      label: "Monthly student loans (USD)",
      defaultValue: "280",
      min: 0,
      step: 10,
      type: "number",
    },
    {
      name: "monthlyCreditCardPayments",
      label: "Monthly credit card minimums (USD)",
      defaultValue: "150",
      min: 0,
      step: 10,
      type: "number",
    },
    {
      name: "monthlyPersonalLoanPayments",
      label: "Monthly personal loans (USD)",
      defaultValue: "0",
      min: 0,
      step: 10,
      type: "number",
    },
    {
      name: "monthlyChildSupportAlimony",
      label: "Child support / alimony (USD)",
      defaultValue: "0",
      min: 0,
      step: 10,
      type: "number",
    },
    { name: "monthlyOtherDebts", label: "Other monthly debt (USD)", defaultValue: "0", min: 0, step: 10, type: "number" },
    {
      name: "targetFrontEndDti",
      label: "Target front-end ratio (%)",
      defaultValue: "31",
      type: "select",
      options: [
        { label: "25 (Conservative)", value: "25" },
        { label: "28 (Standard)", value: "28" },
        { label: "31 (Flexible)", value: "31" },
        { label: "33 (Aggressive)", value: "33" },
      ],
    },
    {
      name: "targetBackEndDti",
      label: "Target back-end ratio (%)",
      defaultValue: "43",
      type: "select",
      options: [
        { label: "35 (Conservative)", value: "35" },
        { label: "36 (Standard)", value: "36" },
        { label: "43 (Flexible)", value: "43" },
        { label: "50 (Aggressive)", value: "50" },
      ],
    },
  ] satisfies CalculatorField[],
  "compound-interest-calculator": [
    { name: "principal", label: "Initial principal (USD)", defaultValue: "10000", min: 0, step: 10, type: "number" },
    { name: "annualRate", label: "Annual return rate (%)", defaultValue: "7", min: 0, step: 0.1, type: "number" },
    { name: "years", label: "Years", defaultValue: "10", min: 0, step: 0.5, type: "number" },
    {
      name: "compoundsPerYear",
      label: "Compounds per year",
      defaultValue: "12",
      type: "select",
      options: [
        { label: "1 (Yearly)", value: "1" },
        { label: "4 (Quarterly)", value: "4" },
        { label: "12 (Monthly)", value: "12" },
        { label: "365 (Daily)", value: "365" },
      ],
    },
  ],
  "simple-interest-calculator": [
    { name: "principal", label: "Principal (USD)", defaultValue: "5000", min: 0, step: 10, type: "number" },
    { name: "annualRate", label: "Annual rate (%)", defaultValue: "5", min: 0, step: 0.1, type: "number" },
    { name: "years", label: "Years", defaultValue: "3", min: 0, step: 0.5, type: "number" },
  ],
  "inflation-calculator": [
    { name: "amount", label: "Current amount (USD)", defaultValue: "1000", min: 0, step: 10, type: "number" },
    {
      name: "annualInflationRate",
      label: "Annual inflation rate (%)",
      defaultValue: "3",
      min: 0,
      step: 0.1,
      type: "number",
    },
    { name: "years", label: "Years", defaultValue: "10", min: 0, step: 0.5, type: "number" },
  ],
  "currency-converter-calculator": [
    { name: "amount", label: "Amount", defaultValue: "1000", min: 0, step: 0.01, type: "number" },
    {
      name: "fromCurrency",
      label: "From currency",
      defaultValue: "USD",
      type: "select",
      options: [
        { label: "USD", value: "USD" },
        { label: "EUR", value: "EUR" },
        { label: "GBP", value: "GBP" },
        { label: "JPY", value: "JPY" },
        { label: "INR", value: "INR" },
        { label: "CAD", value: "CAD" },
        { label: "AUD", value: "AUD" },
      ],
    },
    {
      name: "toCurrency",
      label: "To currency",
      defaultValue: "EUR",
      type: "select",
      options: [
        { label: "USD", value: "USD" },
        { label: "EUR", value: "EUR" },
        { label: "GBP", value: "GBP" },
        { label: "JPY", value: "JPY" },
        { label: "INR", value: "INR" },
        { label: "CAD", value: "CAD" },
        { label: "AUD", value: "AUD" },
      ],
    },
    {
      name: "exchangeRate",
      label: "Exchange rate (1 from = ? to)",
      defaultValue: "0.92",
      min: 0,
      step: 0.0001,
      type: "number",
    },
    {
      name: "conversionFeePercent",
      label: "Conversion fee (%)",
      defaultValue: "0",
      min: 0,
      step: 0.01,
      type: "number",
    },
  ],
  "crypto-profit-calculator": [
    { name: "buyPrice", label: "Buy price (USD)", defaultValue: "60000", min: 0, step: 0.01, type: "number" },
    { name: "sellPrice", label: "Sell price (USD)", defaultValue: "68000", min: 0, step: 0.01, type: "number" },
    { name: "quantity", label: "Quantity", defaultValue: "0.2", min: 0, step: 0.0001, type: "number" },
    {
      name: "tradingFeePercent",
      label: "Fee per trade (%)",
      defaultValue: "0.25",
      min: 0,
      step: 0.01,
      type: "number",
    },
  ],
  "credit-card-payoff-calculator": [
    { name: "balance", label: "Current balance (USD)", defaultValue: "8500", min: 0, step: 10, type: "number" },
    { name: "apr", label: "APR (%)", defaultValue: "21.9", min: 0, step: 0.1, type: "number" },
    { name: "monthlyPayment", label: "Monthly payment (USD)", defaultValue: "300", min: 1, step: 1, type: "number" },
  ],
  "salary-after-tax-calculator": [
    {
      name: "annualSalary",
      label: "Gross annual salary (USD)",
      defaultValue: "85000",
      min: 0,
      step: 100,
      type: "number",
    },
    {
      name: "federalTaxRate",
      label: "Federal tax rate (%)",
      defaultValue: "18",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "stateTaxRate",
      label: "State tax rate (%)",
      defaultValue: "6",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "retirementPercent",
      label: "Retirement contribution (%)",
      defaultValue: "6",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "monthlyBenefitsCost",
      label: "Monthly deductions (USD)",
      defaultValue: "220",
      min: 0,
      step: 1,
      type: "number",
    },
  ],
  "roi-calculator": [
    { name: "investment", label: "Initial investment (USD)", defaultValue: "2000", min: 0, step: 10, type: "number" },
    { name: "returns", label: "Final returns (USD)", defaultValue: "2600", min: 0, step: 10, type: "number" },
  ],
  "profit-margin-calculator": [
    { name: "revenue", label: "Revenue (USD)", defaultValue: "1000", min: 0, step: 1, type: "number" },
    { name: "cost", label: "Cost (USD)", defaultValue: "650", min: 0, step: 1, type: "number" },
  ],
  "markup-calculator": [
    { name: "cost", label: "Unit cost (USD)", defaultValue: "35", min: 0, step: 0.01, type: "number" },
    { name: "markupPercent", label: "Target markup (%)", defaultValue: "50", min: 0, step: 0.1, type: "number" },
  ],
  "vat-calculator": [
    { name: "amount", label: "Base amount (USD)", defaultValue: "100", min: 0, step: 0.01, type: "number" },
    { name: "vatRate", label: "VAT rate (%)", defaultValue: "20", min: 0, step: 0.1, type: "number" },
  ],
  "bmi-calculator": [
    { name: "weightKg", label: "Weight (kg)", defaultValue: "70", min: 1, step: 0.1, type: "number" },
    { name: "heightCm", label: "Height (cm)", defaultValue: "175", min: 30, step: 0.1, type: "number" },
  ],
  "body-fat-calculator": [
    {
      name: "sex",
      label: "Sex",
      defaultValue: "male",
      type: "select",
      options: [
        { label: "Male", value: "male" },
        { label: "Female", value: "female" },
      ],
    },
    { name: "weightKg", label: "Weight (kg)", defaultValue: "75", min: 1, step: 0.1, type: "number" },
    { name: "heightCm", label: "Height (cm)", defaultValue: "178", min: 100, step: 0.1, type: "number" },
    { name: "neckCm", label: "Neck (cm)", defaultValue: "38", min: 10, step: 0.1, type: "number" },
    { name: "waistCm", label: "Waist (cm)", defaultValue: "86", min: 20, step: 0.1, type: "number" },
    { name: "hipCm", label: "Hip (cm, female)", defaultValue: "98", min: 20, step: 0.1, type: "number" },
  ],
  "calorie-needs-calculator": [
    {
      name: "sex",
      label: "Sex",
      defaultValue: "female",
      type: "select",
      options: [
        { label: "Female", value: "female" },
        { label: "Male", value: "male" },
      ],
    },
    { name: "age", label: "Age", defaultValue: "30", min: 1, step: 1, type: "number" },
    { name: "weightKg", label: "Weight (kg)", defaultValue: "65", min: 1, step: 0.1, type: "number" },
    { name: "heightCm", label: "Height (cm)", defaultValue: "168", min: 30, step: 0.1, type: "number" },
    {
      name: "activityFactor",
      label: "Activity level",
      defaultValue: "1.375",
      type: "select",
      options: [
        { label: "Sedentary", value: "1.2" },
        { label: "Lightly active", value: "1.375" },
        { label: "Moderately active", value: "1.55" },
        { label: "Very active", value: "1.725" },
      ],
    },
  ],
  "water-intake-calculator": [
    { name: "weightKg", label: "Weight (kg)", defaultValue: "70", min: 1, step: 0.1, type: "number" },
    { name: "activityMinutes", label: "Exercise minutes/day", defaultValue: "30", min: 0, step: 1, type: "number" },
  ],
  "age-calculator": [
    { name: "birthDate", label: "Date of birth", defaultValue: "1995-01-15", type: "date" },
    {
      name: "asOfDate",
      label: "As of date (optional)",
      defaultValue: "",
      type: "date",
      helper: "Leave empty to calculate age as of today.",
    },
  ],
  "date-difference-calculator": [
    { name: "startDate", label: "Start date", defaultValue: "2026-01-01", type: "date" },
    { name: "endDate", label: "End date", defaultValue: "2026-12-31", type: "date" },
    {
      name: "includeEndDate",
      label: "Count mode",
      defaultValue: "no",
      type: "select",
      options: [
        { label: "Exclusive (exclude end date)", value: "no" },
        { label: "Inclusive (include end date)", value: "yes" },
      ],
      helper: "Inclusive mode counts both start and end dates.",
    },
  ],
  "pregnancy-due-date-calculator": [
    { name: "lmpDate", label: "First day of last period", defaultValue: "2026-01-01", type: "date" },
    { name: "cycleLengthDays", label: "Cycle length (days)", defaultValue: "28", min: 20, step: 1, type: "number" },
  ],
  "savings-goal-calculator": [
    { name: "targetAmount", label: "Target amount (USD)", defaultValue: "50000", min: 1, step: 100, type: "number" },
    { name: "currentSavings", label: "Current savings (USD)", defaultValue: "5000", min: 0, step: 100, type: "number" },
    { name: "years", label: "Years to goal", defaultValue: "5", min: 0.1, step: 0.1, type: "number" },
    { name: "annualReturn", label: "Expected annual return (%)", defaultValue: "5", min: 0, step: 0.1, type: "number" },
  ],
  "break-even-calculator": [
    { name: "fixedCosts", label: "Fixed costs (USD)", defaultValue: "15000", min: 0, step: 100, type: "number" },
    { name: "variableCostPerUnit", label: "Variable cost/unit (USD)", defaultValue: "20", min: 0, step: 0.01, type: "number" },
    { name: "unitPrice", label: "Selling price/unit (USD)", defaultValue: "45", min: 0, step: 0.01, type: "number" },
  ],
  "startup-cost-estimator": [
    { name: "oneTimeCosts", label: "One-time setup costs (USD)", defaultValue: "25000", min: 0, step: 100, type: "number" },
    { name: "monthlyBurn", label: "Monthly operating burn (USD)", defaultValue: "12000", min: 0, step: 100, type: "number" },
    { name: "runwayMonths", label: "Runway target (months)", defaultValue: "12", min: 1, step: 1, type: "number" },
    { name: "contingencyPercent", label: "Contingency buffer (%)", defaultValue: "15", min: 0, step: 1, type: "number" },
  ],
  "freelance-rate-calculator": [
    {
      name: "targetMonthlyIncome",
      label: "Target monthly income (USD)",
      defaultValue: "4000",
      min: 0,
      step: 50,
      type: "number",
    },
    { name: "monthlyExpenses", label: "Monthly expenses (USD)", defaultValue: "1500", min: 0, step: 50, type: "number" },
    {
      name: "billableHoursPerMonth",
      label: "Billable hours/month",
      defaultValue: "80",
      min: 1,
      step: 1,
      type: "number",
    },
    { name: "desiredProfitPercent", label: "Desired profit (%)", defaultValue: "20", min: 0, step: 1, type: "number" },
  ],
  "percentage-calculator": [
    {
      name: "percent",
      label: "Percentage (%)",
      defaultValue: "20",
      step: 0.1,
      type: "number",
      helper: "Used for X% of Y, +X% / −X% change, and reverse percentage.",
    },
    {
      name: "baseValue",
      label: "Base value (Y)",
      defaultValue: "250",
      step: 1,
      type: "number",
      helper: "The whole or starting number you are taking a percentage of.",
    },
    {
      name: "fromValue",
      label: "First / starting value (X)",
      defaultValue: "120",
      step: 1,
      type: "number",
      helper: "Used for 'X is what % of Y' and '% change from X to Z'.",
    },
    {
      name: "toValue",
      label: "Second / ending value (Z)",
      defaultValue: "156",
      step: 1,
      type: "number",
      helper: "Used for percentage increase/decrease and percentage difference.",
    },
  ],
  "discount-calculator": [
    {
      name: "originalPrice",
      label: "Original price per item (USD)",
      defaultValue: "120",
      min: 0,
      step: 1,
      type: "number",
    },
    {
      name: "discountPercent",
      label: "Primary discount (%)",
      defaultValue: "25",
      min: 0,
      step: 1,
      type: "number",
    },
    {
      name: "extraDiscountPercent",
      label: "Stacked / extra coupon (%)",
      defaultValue: "10",
      min: 0,
      step: 1,
      type: "number",
      helper: "Applied after the first discount (e.g. 'extra 10% off sale items').",
    },
    {
      name: "flatCoupon",
      label: "Flat promo code off (USD)",
      defaultValue: "0",
      min: 0,
      step: 1,
      type: "number",
    },
    {
      name: "salesTaxPercent",
      label: "Sales tax (%)",
      defaultValue: "7.5",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "quantity",
      label: "Quantity",
      defaultValue: "1",
      min: 1,
      step: 1,
      type: "number",
    },
  ],
  "tip-calculator": [
    {
      name: "billAmount",
      label: "Bill subtotal (USD)",
      defaultValue: "85",
      min: 0,
      step: 1,
      type: "number",
    },
    {
      name: "tipPercent",
      label: "Tip percentage (%)",
      defaultValue: "18",
      min: 0,
      step: 1,
      type: "number",
    },
    {
      name: "taxPercent",
      label: "Sales tax (%)",
      defaultValue: "8",
      min: 0,
      step: 0.1,
      type: "number",
    },
    {
      name: "splitCount",
      label: "Number of people splitting",
      defaultValue: "2",
      min: 1,
      step: 1,
      type: "number",
    },
    {
      name: "tipOnTax",
      label: "Tip calculation basis",
      defaultValue: "no",
      type: "select",
      options: [
        { label: "Pre-tax subtotal (Recommended)", value: "no" },
        { label: "Post-tax total", value: "yes" },
      ],
    },
  ],
  "gpa-calculator": [
    {
      name: "currentGpa",
      label: "Current cumulative GPA",
      defaultValue: "3.4",
      min: 0,
      step: 0.01,
      type: "number",
      helper: "Enter 0 if this is your first semester.",
    },
    {
      name: "currentCredits",
      label: "Completed credits so far",
      defaultValue: "60",
      min: 0,
      step: 1,
      type: "number",
    },
    {
      name: "course1Grade",
      label: "Course 1 grade",
      defaultValue: "4.0",
      type: "select",
      options: [
        { label: "A / A+ (4.0)", value: "4.0" },
        { label: "A- (3.7)", value: "3.7" },
        { label: "B+ (3.3)", value: "3.3" },
        { label: "B (3.0)", value: "3.0" },
        { label: "B- (2.7)", value: "2.7" },
        { label: "C+ (2.3)", value: "2.3" },
        { label: "C (2.0)", value: "2.0" },
        { label: "C- (1.7)", value: "1.7" },
        { label: "D (1.0)", value: "1.0" },
        { label: "F (0.0)", value: "0.0" },
      ],
    },
    { name: "course1Credits", label: "Course 1 credits", defaultValue: "4", min: 0, step: 1, type: "number" },
    {
      name: "course2Grade",
      label: "Course 2 grade",
      defaultValue: "3.7",
      type: "select",
      options: [
        { label: "A / A+ (4.0)", value: "4.0" },
        { label: "A- (3.7)", value: "3.7" },
        { label: "B+ (3.3)", value: "3.3" },
        { label: "B (3.0)", value: "3.0" },
        { label: "B- (2.7)", value: "2.7" },
        { label: "C+ (2.3)", value: "2.3" },
        { label: "C (2.0)", value: "2.0" },
        { label: "C- (1.7)", value: "1.7" },
        { label: "D (1.0)", value: "1.0" },
        { label: "F (0.0)", value: "0.0" },
      ],
    },
    { name: "course2Credits", label: "Course 2 credits", defaultValue: "3", min: 0, step: 1, type: "number" },
    {
      name: "course3Grade",
      label: "Course 3 grade",
      defaultValue: "3.3",
      type: "select",
      options: [
        { label: "A / A+ (4.0)", value: "4.0" },
        { label: "A- (3.7)", value: "3.7" },
        { label: "B+ (3.3)", value: "3.3" },
        { label: "B (3.0)", value: "3.0" },
        { label: "B- (2.7)", value: "2.7" },
        { label: "C+ (2.3)", value: "2.3" },
        { label: "C (2.0)", value: "2.0" },
        { label: "C- (1.7)", value: "1.7" },
        { label: "D (1.0)", value: "1.0" },
        { label: "F (0.0)", value: "0.0" },
      ],
    },
    { name: "course3Credits", label: "Course 3 credits", defaultValue: "3", min: 0, step: 1, type: "number" },
    {
      name: "course4Grade",
      label: "Course 4 grade",
      defaultValue: "4.0",
      type: "select",
      options: [
        { label: "A / A+ (4.0)", value: "4.0" },
        { label: "A- (3.7)", value: "3.7" },
        { label: "B+ (3.3)", value: "3.3" },
        { label: "B (3.0)", value: "3.0" },
        { label: "B- (2.7)", value: "2.7" },
        { label: "C+ (2.3)", value: "2.3" },
        { label: "C (2.0)", value: "2.0" },
        { label: "C- (1.7)", value: "1.7" },
        { label: "D (1.0)", value: "1.0" },
        { label: "F (0.0)", value: "0.0" },
      ],
    },
    { name: "course4Credits", label: "Course 4 credits", defaultValue: "3", min: 0, step: 1, type: "number" },
    {
      name: "targetGpa",
      label: "Target cumulative GPA goal",
      defaultValue: "3.6",
      min: 0,
      step: 0.05,
      type: "number",
    },
    {
      name: "futureCredits",
      label: "Future credits to reach target",
      defaultValue: "15",
      min: 1,
      step: 1,
      type: "number",
    },
  ],
};

interface CalculatorPreset {
  label: string;
  values: Record<string, string>;
}

const calculatorSubtitles: Record<CalculatorId, string> = {
  "loan-emi-calculator": "Plan loan payments with amortization detail and repayment impact.",
  "auto-loan-calculator": "Estimate realistic car-financing cost with tax, fees, trade-in, and APR.",
  "refinance-calculator": "Compare refinance options with payment delta, break-even time, and lifetime cost impact.",
  "mortgage-calculator": "Estimate all-in home payments with taxes, insurance, and HOA included.",
  "debt-to-income-calculator": "Model lender-style front-end/back-end DTI and affordability headroom in one view.",
  "compound-interest-calculator": "Model long-term growth and compounding outcomes year by year.",
  "simple-interest-calculator": "Quickly estimate simple-interest returns for fixed-rate periods.",
  "inflation-calculator": "Project future price impact and loss of purchasing power over time.",
  "currency-converter-calculator": "Convert currencies using your rate assumptions and fee impact.",
  "crypto-profit-calculator": "Evaluate crypto trade outcomes including entry/exit fees.",
  "credit-card-payoff-calculator": "See how payment size changes debt payoff time and interest cost.",
  "salary-after-tax-calculator": "Estimate realistic take-home pay after taxes and deductions.",
  "roi-calculator": "Measure profitability and capital efficiency for campaigns and investments.",
  "profit-margin-calculator": "Tune price, cost, margin, and markup for sustainable profitability.",
  "markup-calculator": "Set retail selling price from your target markup and unit cost.",
  "vat-calculator": "Compute tax-inclusive totals with accurate VAT breakdowns.",
  "bmi-calculator": "Check body mass index and healthy range guidance.",
  "body-fat-calculator": "Estimate body-fat percentage and lean mass using body measurements.",
  "calorie-needs-calculator": "Estimate maintenance, cut, and gain calorie targets.",
  "water-intake-calculator": "Set a hydration target based on body weight and activity.",
  "age-calculator": "Calculate exact age, next birthday, and total time lived from birth date.",
  "date-difference-calculator": "Compare two dates with exact calendar, day, and business-day differences.",
  "pregnancy-due-date-calculator": "Estimate due date and current gestational age from LMP.",
  "savings-goal-calculator": "Calculate the monthly contribution needed to hit your target.",
  "break-even-calculator": "See units and revenue needed to cover fixed and variable costs.",
  "startup-cost-estimator": "Forecast startup capital requirements with runway and contingency.",
  "freelance-rate-calculator": "Set hourly/day rates aligned with income and profit goals.",
  "percentage-calculator": "Calculate X% of Y, what percent X is of Y, percentage change, and reverse percentages in one view.",
  "discount-calculator": "Calculate sale price, stacked discounts, promo codes, tax, and exact savings.",
  "tip-calculator": "Calculate tip amounts, pre-tax vs post-tax gratuities, and per-person bill splits.",
  "gpa-calculator": "Calculate semester GPA, cumulative GPA, and required future grades to hit your target GPA.",
};

const calculatorPresets: Record<CalculatorId, CalculatorPreset[]> = {
  "loan-emi-calculator": [
    { label: "Home Loan", values: { principal: "250000", annualRate: "7.5", months: "360" } },
    { label: "Car Loan", values: { principal: "28000", annualRate: "6.8", months: "60" } },
  ],
  "auto-loan-calculator": [
    {
      label: "New sedan",
      values: {
        vehiclePrice: "36000",
        downPayment: "4000",
        tradeInValue: "2500",
        salesTaxRate: "7",
        dealerFees: "995",
        annualRate: "6.1",
        months: "60",
      },
    },
    {
      label: "Used SUV",
      values: {
        vehiclePrice: "28000",
        downPayment: "2500",
        tradeInValue: "1500",
        salesTaxRate: "7.5",
        dealerFees: "850",
        annualRate: "7.8",
        months: "72",
      },
    },
    {
      label: "Short-term payoff",
      values: {
        vehiclePrice: "42000",
        downPayment: "8000",
        tradeInValue: "3000",
        salesTaxRate: "8",
        dealerFees: "1200",
        annualRate: "5.5",
        months: "48",
      },
    },
  ],
  "refinance-calculator": [
    {
      label: "Rate drop refinance",
      values: {
        currentBalance: "320000",
        currentRate: "7.1",
        remainingMonths: "324",
        newRate: "5.9",
        newMonths: "360",
        closingCosts: "6500",
        cashOutAmount: "0",
        rollClosingCosts: "yes",
      },
    },
    {
      label: "Shorter term refinance",
      values: {
        currentBalance: "280000",
        currentRate: "6.8",
        remainingMonths: "300",
        newRate: "5.75",
        newMonths: "240",
        closingCosts: "5500",
        cashOutAmount: "0",
        rollClosingCosts: "yes",
      },
    },
    {
      label: "Cash-out refinance",
      values: {
        currentBalance: "240000",
        currentRate: "6.4",
        remainingMonths: "264",
        newRate: "6.1",
        newMonths: "300",
        closingCosts: "7000",
        cashOutAmount: "25000",
        rollClosingCosts: "yes",
      },
    },
  ],
  "mortgage-calculator": [
    {
      label: "Starter home",
      values: {
        homePrice: "350000",
        downPayment: "70000",
        annualRate: "6.4",
        years: "30",
        annualPropertyTaxRate: "1.1",
        annualHomeInsurance: "1400",
        monthlyHoa: "0",
      },
    },
    {
      label: "Urban condo",
      values: {
        homePrice: "520000",
        downPayment: "104000",
        annualRate: "6.1",
        years: "30",
        annualPropertyTaxRate: "1.3",
        annualHomeInsurance: "2100",
        monthlyHoa: "360",
      },
    },
  ],
  "debt-to-income-calculator": [
    {
      label: "Conservative household",
      values: {
        grossMonthlyIncome: "9000",
        coBorrowerMonthlyIncome: "0",
        otherMonthlyIncome: "500",
        monthlyHousingPayment: "1900",
        monthlyPropertyTax: "280",
        monthlyInsuranceHoa: "180",
        monthlyCarPayment: "320",
        monthlyStudentLoanPayment: "140",
        monthlyCreditCardPayments: "90",
        monthlyPersonalLoanPayments: "0",
        monthlyChildSupportAlimony: "0",
        monthlyOtherDebts: "0",
        targetFrontEndDti: "28",
        targetBackEndDti: "36",
      },
    },
    {
      label: "Typical buyer profile",
      values: {
        grossMonthlyIncome: "8500",
        coBorrowerMonthlyIncome: "1500",
        otherMonthlyIncome: "0",
        monthlyHousingPayment: "2500",
        monthlyPropertyTax: "420",
        monthlyInsuranceHoa: "260",
        monthlyCarPayment: "520",
        monthlyStudentLoanPayment: "240",
        monthlyCreditCardPayments: "190",
        monthlyPersonalLoanPayments: "120",
        monthlyChildSupportAlimony: "0",
        monthlyOtherDebts: "80",
        targetFrontEndDti: "31",
        targetBackEndDti: "43",
      },
    },
    {
      label: "High debt pressure",
      values: {
        grossMonthlyIncome: "7000",
        coBorrowerMonthlyIncome: "0",
        otherMonthlyIncome: "0",
        monthlyHousingPayment: "2300",
        monthlyPropertyTax: "320",
        monthlyInsuranceHoa: "200",
        monthlyCarPayment: "650",
        monthlyStudentLoanPayment: "420",
        monthlyCreditCardPayments: "380",
        monthlyPersonalLoanPayments: "260",
        monthlyChildSupportAlimony: "150",
        monthlyOtherDebts: "120",
        targetFrontEndDti: "28",
        targetBackEndDti: "36",
      },
    },
  ],
  "compound-interest-calculator": [
    {
      label: "Retirement (25y)",
      values: { principal: "25000", annualRate: "8", years: "25", compoundsPerYear: "12" },
    },
    {
      label: "Conservative (10y)",
      values: { principal: "10000", annualRate: "5", years: "10", compoundsPerYear: "4" },
    },
  ],
  "simple-interest-calculator": [
    { label: "Short-term deposit", values: { principal: "5000", annualRate: "4.5", years: "2" } },
    { label: "Corporate note", values: { principal: "25000", annualRate: "6.2", years: "3" } },
  ],
  "inflation-calculator": [
    { label: "Moderate inflation", values: { amount: "1000", annualInflationRate: "3", years: "10" } },
    { label: "High inflation", values: { amount: "1000", annualInflationRate: "7", years: "10" } },
  ],
  "currency-converter-calculator": [
    {
      label: "USD to EUR",
      values: { amount: "1500", fromCurrency: "USD", toCurrency: "EUR", exchangeRate: "0.92", conversionFeePercent: "0.5" },
    },
    {
      label: "USD to JPY",
      values: { amount: "1500", fromCurrency: "USD", toCurrency: "JPY", exchangeRate: "149.4", conversionFeePercent: "1" },
    },
  ],
  "crypto-profit-calculator": [
    { label: "BTC swing trade", values: { buyPrice: "60000", sellPrice: "72000", quantity: "0.15", tradingFeePercent: "0.2" } },
    { label: "ETH quick trade", values: { buyPrice: "3100", sellPrice: "3450", quantity: "2.5", tradingFeePercent: "0.35" } },
  ],
  "credit-card-payoff-calculator": [
    { label: "Aggressive payoff", values: { balance: "8500", apr: "21.9", monthlyPayment: "420" } },
    { label: "Moderate payoff", values: { balance: "8500", apr: "21.9", monthlyPayment: "260" } },
  ],
  "salary-after-tax-calculator": [
    {
      label: "Mid-career role",
      values: { annualSalary: "95000", federalTaxRate: "18", stateTaxRate: "6", retirementPercent: "8", monthlyBenefitsCost: "260" },
    },
    {
      label: "Senior role",
      values: { annualSalary: "140000", federalTaxRate: "24", stateTaxRate: "7", retirementPercent: "10", monthlyBenefitsCost: "420" },
    },
  ],
  "roi-calculator": [
    { label: "Marketing campaign", values: { investment: "1500", returns: "4200" } },
    { label: "Equipment upgrade", values: { investment: "8000", returns: "11200" } },
  ],
  "profit-margin-calculator": [
    { label: "SaaS plan", values: { revenue: "49", cost: "12" } },
    { label: "Ecommerce product", values: { revenue: "80", cost: "42" } },
  ],
  "markup-calculator": [
    { label: "Retail 50%", values: { cost: "35", markupPercent: "50" } },
    { label: "Premium 120%", values: { cost: "85", markupPercent: "120" } },
  ],
  "vat-calculator": [
    { label: "Standard VAT 20%", values: { amount: "500", vatRate: "20" } },
    { label: "Reduced VAT 5%", values: { amount: "500", vatRate: "5" } },
  ],
  "bmi-calculator": [
    { label: "Average adult", values: { weightKg: "72", heightCm: "175" } },
    { label: "Athletic build", values: { weightKg: "82", heightCm: "183" } },
  ],
  "body-fat-calculator": [
    {
      label: "Male profile",
      values: { sex: "male", weightKg: "78", heightCm: "178", neckCm: "39", waistCm: "88", hipCm: "98" },
    },
    {
      label: "Female profile",
      values: { sex: "female", weightKg: "64", heightCm: "168", neckCm: "33", waistCm: "76", hipCm: "98" },
    },
  ],
  "calorie-needs-calculator": [
    {
      label: "Desk worker",
      values: { sex: "female", age: "30", weightKg: "65", heightCm: "168", activityFactor: "1.2" },
    },
    {
      label: "Active athlete",
      values: { sex: "male", age: "28", weightKg: "78", heightCm: "180", activityFactor: "1.725" },
    },
  ],
  "water-intake-calculator": [
    { label: "Low activity", values: { weightKg: "70", activityMinutes: "20" } },
    { label: "High activity", values: { weightKg: "70", activityMinutes: "90" } },
  ],
  "age-calculator": [
    { label: "Adult profile", values: { birthDate: "1995-01-15", asOfDate: "" } },
    { label: "School age profile", values: { birthDate: "2012-09-01", asOfDate: "" } },
  ],
  "date-difference-calculator": [
    { label: "Q1 planning window", values: { startDate: "2026-01-01", endDate: "2026-03-31", includeEndDate: "no" } },
    { label: "30-day sprint (inclusive)", values: { startDate: "2026-04-01", endDate: "2026-04-30", includeEndDate: "yes" } },
  ],
  "pregnancy-due-date-calculator": [
    { label: "28-day cycle", values: { lmpDate: "2026-01-01", cycleLengthDays: "28" } },
    { label: "32-day cycle", values: { lmpDate: "2026-01-01", cycleLengthDays: "32" } },
  ],
  "savings-goal-calculator": [
    {
      label: "Emergency fund",
      values: { targetAmount: "15000", currentSavings: "2000", years: "2", annualReturn: "3.5" },
    },
    {
      label: "House down payment",
      values: { targetAmount: "60000", currentSavings: "10000", years: "5", annualReturn: "5.5" },
    },
  ],
  "break-even-calculator": [
    { label: "Product launch", values: { fixedCosts: "20000", variableCostPerUnit: "18", unitPrice: "45" } },
    { label: "Service package", values: { fixedCosts: "8000", variableCostPerUnit: "45", unitPrice: "140" } },
  ],
  "startup-cost-estimator": [
    { label: "Lean SaaS", values: { oneTimeCosts: "18000", monthlyBurn: "9000", runwayMonths: "12", contingencyPercent: "15" } },
    { label: "Marketplace launch", values: { oneTimeCosts: "45000", monthlyBurn: "22000", runwayMonths: "18", contingencyPercent: "20" } },
  ],
  "freelance-rate-calculator": [
    {
      label: "Solo consultant",
      values: { targetMonthlyIncome: "6000", monthlyExpenses: "2200", billableHoursPerMonth: "85", desiredProfitPercent: "25" },
    },
    {
      label: "Part-time specialist",
      values: { targetMonthlyIncome: "3000", monthlyExpenses: "1100", billableHoursPerMonth: "45", desiredProfitPercent: "20" },
    },
  ],
  "percentage-calculator": [
    { label: "20% of 250", values: { percent: "20", baseValue: "250", fromValue: "50", toValue: "300" } },
    { label: "15% tax/tip on 80", values: { percent: "15", baseValue: "80", fromValue: "80", toValue: "92" } },
    { label: "Price jump 120 → 156", values: { percent: "30", baseValue: "120", fromValue: "120", toValue: "156" } },
  ],
  "discount-calculator": [
    {
      label: "25% off + 10% stacked",
      values: { originalPrice: "120", discountPercent: "25", extraDiscountPercent: "10", flatCoupon: "0", salesTaxPercent: "7.5", quantity: "1" },
    },
    {
      label: "Black Friday 40% off",
      values: { originalPrice: "250", discountPercent: "40", extraDiscountPercent: "0", flatCoupon: "15", salesTaxPercent: "8", quantity: "1" },
    },
  ],
  "tip-calculator": [
    { label: "Dinner for 2 (18%)", values: { billAmount: "85", tipPercent: "18", taxPercent: "8", splitCount: "2", tipOnTax: "no" } },
    { label: "Group of 4 (20%)", values: { billAmount: "180", tipPercent: "20", taxPercent: "8.5", splitCount: "4", tipOnTax: "no" } },
    { label: "Quick lunch (15%)", values: { billAmount: "32", tipPercent: "15", taxPercent: "7", splitCount: "1", tipOnTax: "no" } },
  ],
  "gpa-calculator": [
    {
      label: "Dean's List push",
      values: {
        currentGpa: "3.45",
        currentCredits: "60",
        course1Grade: "4.0",
        course1Credits: "4",
        course2Grade: "4.0",
        course2Credits: "3",
        course3Grade: "3.7",
        course3Credits: "3",
        course4Grade: "3.7",
        course4Credits: "3",
        targetGpa: "3.6",
        futureCredits: "15",
      },
    },
    {
      label: "First-year student",
      values: {
        currentGpa: "0",
        currentCredits: "0",
        course1Grade: "3.7",
        course1Credits: "4",
        course2Grade: "3.3",
        course2Credits: "4",
        course3Grade: "4.0",
        course3Credits: "3",
        course4Grade: "3.0",
        course4Credits: "3",
        targetGpa: "3.5",
        futureCredits: "15",
      },
    },
  ],
};

const CALCULATORS_WITH_DISPLAY_CURRENCY = new Set<CalculatorId>([
  "loan-emi-calculator",
  "auto-loan-calculator",
  "refinance-calculator",
  "mortgage-calculator",
  "debt-to-income-calculator",
  "compound-interest-calculator",
  "simple-interest-calculator",
  "inflation-calculator",
  "crypto-profit-calculator",
  "credit-card-payoff-calculator",
  "salary-after-tax-calculator",
  "roi-calculator",
  "profit-margin-calculator",
  "markup-calculator",
  "vat-calculator",
  "discount-calculator",
  "tip-calculator",
  "savings-goal-calculator",
  "break-even-calculator",
  "startup-cost-estimator",
  "freelance-rate-calculator",
]);

const MONEY_LABEL_PATTERN = /\(USD\)\s*$/i;
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;

function formatCurrencyValue(value: number, currency = "USD"): string {
  return formatCurrencyWithCode(value, currency);
}

function sanitizeCalculatorCurrencyCode(value: string | undefined): string {
  if (!value) return "USD";
  const normalized = value.trim().toUpperCase();
  return CURRENCY_CODE_PATTERN.test(normalized) ? normalized : "USD";
}

function formatCalculatorFieldLabel(field: CalculatorField, currency: string): string {
  if (!MONEY_LABEL_PATTERN.test(field.label)) return field.label;
  return `${field.label.replace(MONEY_LABEL_PATTERN, "").trim()} (${currency})`;
}

function stringifyRows(rows: ResultRow[]): string {
  return rows.map((row) => `${row.label}: ${row.value}`).join("\n");
}

interface CalculatorScenarioSnapshot {
  id: string;
  label: string;
  createdAt: number;
  values: Record<string, string>;
  currency: string;
}

type GoalDirection = "at-most" | "at-least";

interface CalculatorGoalConfig {
  metricLabel: string;
  target: number;
  direction: GoalDirection;
  lastReachedAt: number | null;
}

interface CalculatorComparisonRow {
  label: string;
  values: string[];
  deltas: Array<number | null>;
}

interface FinanceProfilePreset {
  id: string;
  label: string;
  description: string;
  values: Record<string, string>;
}

interface CalculatorFunnelLink {
  id: CalculatorId;
  label: string;
  description: string;
}

const FINANCE_PROFILE_STORAGE_KEY = "utiliora-calculator-finance-profile-v1";

const FINANCE_PROFILE_PRESETS: FinanceProfilePreset[] = [
  {
    id: "single",
    label: "Single Professional",
    description: "Balanced debt and savings assumptions for one income household.",
    values: {
      grossMonthlyIncome: "7000",
      coBorrowerMonthlyIncome: "0",
      otherMonthlyIncome: "0",
      monthlyHousingPayment: "1800",
      monthlyPropertyTax: "250",
      monthlyInsuranceHoa: "150",
      monthlyCarPayment: "280",
      monthlyStudentLoanPayment: "180",
      monthlyCreditCardPayments: "120",
      monthlyPersonalLoanPayments: "0",
      monthlyChildSupportAlimony: "0",
      monthlyOtherDebts: "0",
      annualSalary: "84000",
      federalTaxRate: "18",
      stateTaxRate: "5",
      retirementPercent: "8",
      monthlyBenefitsCost: "220",
      targetMonthlyIncome: "5200",
      monthlyExpenses: "1800",
      billableHoursPerMonth: "80",
      desiredProfitPercent: "20",
      balance: "6500",
      apr: "21.9",
      monthlyPayment: "280",
      targetAmount: "25000",
      currentSavings: "4000",
      years: "3",
      annualReturn: "5",
    },
  },
  {
    id: "couple",
    label: "Dual Income Couple",
    description: "Two-income household with moderate recurring debt obligations.",
    values: {
      grossMonthlyIncome: "8500",
      coBorrowerMonthlyIncome: "3200",
      otherMonthlyIncome: "300",
      monthlyHousingPayment: "2600",
      monthlyPropertyTax: "420",
      monthlyInsuranceHoa: "240",
      monthlyCarPayment: "520",
      monthlyStudentLoanPayment: "260",
      monthlyCreditCardPayments: "190",
      monthlyPersonalLoanPayments: "140",
      monthlyChildSupportAlimony: "0",
      monthlyOtherDebts: "100",
      annualSalary: "142000",
      federalTaxRate: "22",
      stateTaxRate: "6",
      retirementPercent: "10",
      monthlyBenefitsCost: "420",
      targetMonthlyIncome: "7800",
      monthlyExpenses: "3200",
      billableHoursPerMonth: "100",
      desiredProfitPercent: "25",
      balance: "9800",
      apr: "19.5",
      monthlyPayment: "420",
      targetAmount: "60000",
      currentSavings: "12000",
      years: "5",
      annualReturn: "5.5",
    },
  },
  {
    id: "family",
    label: "Family Budget",
    description: "Higher housing and childcare pressure with conservative debt targets.",
    values: {
      grossMonthlyIncome: "9200",
      coBorrowerMonthlyIncome: "2800",
      otherMonthlyIncome: "700",
      monthlyHousingPayment: "3200",
      monthlyPropertyTax: "520",
      monthlyInsuranceHoa: "320",
      monthlyCarPayment: "650",
      monthlyStudentLoanPayment: "210",
      monthlyCreditCardPayments: "260",
      monthlyPersonalLoanPayments: "180",
      monthlyChildSupportAlimony: "350",
      monthlyOtherDebts: "170",
      annualSalary: "165000",
      federalTaxRate: "24",
      stateTaxRate: "7",
      retirementPercent: "9",
      monthlyBenefitsCost: "560",
      targetMonthlyIncome: "9600",
      monthlyExpenses: "5200",
      billableHoursPerMonth: "120",
      desiredProfitPercent: "20",
      balance: "14500",
      apr: "20.5",
      monthlyPayment: "560",
      targetAmount: "90000",
      currentSavings: "18000",
      years: "6",
      annualReturn: "5",
    },
  },
  {
    id: "business",
    label: "Small Business Operator",
    description: "Owner-operator profile with variable cash flow and stronger margin targets.",
    values: {
      grossMonthlyIncome: "11000",
      coBorrowerMonthlyIncome: "0",
      otherMonthlyIncome: "1800",
      monthlyHousingPayment: "2800",
      monthlyPropertyTax: "380",
      monthlyInsuranceHoa: "220",
      monthlyCarPayment: "540",
      monthlyStudentLoanPayment: "0",
      monthlyCreditCardPayments: "310",
      monthlyPersonalLoanPayments: "450",
      monthlyChildSupportAlimony: "0",
      monthlyOtherDebts: "240",
      annualSalary: "132000",
      federalTaxRate: "24",
      stateTaxRate: "5",
      retirementPercent: "12",
      monthlyBenefitsCost: "300",
      targetMonthlyIncome: "12000",
      monthlyExpenses: "4800",
      billableHoursPerMonth: "90",
      desiredProfitPercent: "30",
      balance: "21000",
      apr: "23.5",
      monthlyPayment: "900",
      targetAmount: "120000",
      currentSavings: "25000",
      years: "5",
      annualReturn: "6",
    },
  },
];

const FINANCE_CALCULATORS = new Set<CalculatorId>([
  "loan-emi-calculator",
  "auto-loan-calculator",
  "refinance-calculator",
  "mortgage-calculator",
  "debt-to-income-calculator",
  "compound-interest-calculator",
  "simple-interest-calculator",
  "inflation-calculator",
  "currency-converter-calculator",
  "crypto-profit-calculator",
  "credit-card-payoff-calculator",
  "salary-after-tax-calculator",
  "roi-calculator",
  "profit-margin-calculator",
  "markup-calculator",
  "vat-calculator",
  "savings-goal-calculator",
  "break-even-calculator",
  "startup-cost-estimator",
  "freelance-rate-calculator",
]);

const CALCULATOR_FUNNEL_LINKS: Partial<Record<CalculatorId, CalculatorFunnelLink[]>> = {
  "loan-emi-calculator": [
    {
      id: "debt-to-income-calculator",
      label: "Check DTI impact",
      description: "See whether this loan payment keeps your debt ratios lender-friendly.",
    },
    {
      id: "mortgage-calculator",
      label: "Move to mortgage plan",
      description: "Model full home-payment structure with taxes, insurance, and HOA.",
    },
    {
      id: "credit-card-payoff-calculator",
      label: "Optimize debt stack",
      description: "Reallocate cash flow to reduce high-interest debt first.",
    },
  ],
  "auto-loan-calculator": [
    {
      id: "debt-to-income-calculator",
      label: "Check affordability ratio",
      description: "Push your estimated car payment into DTI before committing to financing.",
    },
    {
      id: "credit-card-payoff-calculator",
      label: "Protect monthly cash flow",
      description: "Model high-interest debt payoff so auto financing stays manageable.",
    },
  ],
  "refinance-calculator": [
    {
      id: "debt-to-income-calculator",
      label: "Validate new payment",
      description: "Push the refinanced monthly payment into DTI and confirm affordability.",
    },
    {
      id: "savings-goal-calculator",
      label: "Deploy monthly savings",
      description: "Turn payment savings into an automatic savings/investment timeline.",
    },
  ],
  "mortgage-calculator": [
    {
      id: "debt-to-income-calculator",
      label: "Qualify this payment",
      description: "Push your mortgage assumptions into DTI to test eligibility.",
    },
    {
      id: "savings-goal-calculator",
      label: "Plan down payment",
      description: "Create a timeline to build your down-payment target.",
    },
    {
      id: "refinance-calculator",
      label: "Test refinance scenario",
      description: "Compare your existing mortgage setup against a potential refinance offer.",
    },
  ],
  "debt-to-income-calculator": [
    {
      id: "mortgage-calculator",
      label: "Convert to home budget",
      description: "Use DTI results to build a workable housing payment scenario.",
    },
    {
      id: "loan-emi-calculator",
      label: "Estimate new-loan EMI",
      description: "Simulate additional debt before taking a loan offer.",
    },
    {
      id: "auto-loan-calculator",
      label: "Estimate car loan payment",
      description: "Convert your debt headroom into a realistic auto-loan scenario.",
    },
    {
      id: "refinance-calculator",
      label: "Estimate refinance impact",
      description: "Measure if a refinance payment helps or hurts your total debt position.",
    },
    {
      id: "credit-card-payoff-calculator",
      label: "Reduce DTI faster",
      description: "Plan a card-payoff strategy to improve your back-end DTI.",
    },
  ],
  "credit-card-payoff-calculator": [
    {
      id: "debt-to-income-calculator",
      label: "Track DTI improvement",
      description: "See how credit-card payment changes can improve qualification odds.",
    },
    {
      id: "savings-goal-calculator",
      label: "Rebuild reserves",
      description: "Create an emergency-fund plan after debt cleanup.",
    },
  ],
  "salary-after-tax-calculator": [
    {
      id: "savings-goal-calculator",
      label: "Allocate take-home",
      description: "Turn your net monthly pay into a concrete savings timeline.",
    },
    {
      id: "debt-to-income-calculator",
      label: "Measure affordability",
      description: "Convert income assumptions into lender-style debt ratios.",
    },
  ],
};

function sanitizeScenarioLabel(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 60);
}

function parseDisplayNumber(value: string): number | null {
  const normalized = value.replace(/,/g, "");
  const matches = normalized.match(/-?\d+(\.\d+)?/g);
  if (!matches?.length) return null;
  const parsed = Number(matches[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function getRowNumericValue(rows: ResultRow[], label: string): number | null {
  const row = rows.find((entry) => entry.label === label);
  if (!row) return null;
  return parseDisplayNumber(row.value);
}

function estimateMonthlyPayment(principal: number, annualRate: number, months: number): number {
  const safePrincipal = Math.max(0, principal);
  const safeMonths = Math.max(1, Math.round(months));
  const monthlyRate = Math.max(0, annualRate) / 1200;
  if (monthlyRate === 0) return safePrincipal / safeMonths;
  const factor = Math.pow(1 + monthlyRate, safeMonths);
  return (safePrincipal * monthlyRate * factor) / (factor - 1);
}

function buildFunnelPrefillValues(
  sourceId: CalculatorId,
  targetId: CalculatorId,
  values: Record<string, string>,
): Record<string, string> | null {
  if (sourceId === "mortgage-calculator" && targetId === "debt-to-income-calculator") {
    const homePrice = Math.max(0, safeNumberValue(values.homePrice));
    const downPayment = Math.max(0, safeNumberValue(values.downPayment));
    const annualRate = Math.max(0, safeNumberValue(values.annualRate));
    const years = Math.max(1, safeNumberValue(values.years));
    const annualPropertyTaxRate = Math.max(0, safeNumberValue(values.annualPropertyTaxRate));
    const annualHomeInsurance = Math.max(0, safeNumberValue(values.annualHomeInsurance));
    const monthlyHoa = Math.max(0, safeNumberValue(values.monthlyHoa));
    const principal = Math.max(0, homePrice - downPayment);
    const monthlyHousingPayment = estimateMonthlyPayment(principal, annualRate, years * 12);
    const monthlyPropertyTax = (homePrice * (annualPropertyTaxRate / 100)) / 12;
    const monthlyInsuranceHoa = annualHomeInsurance / 12 + monthlyHoa;
    return {
      monthlyHousingPayment: monthlyHousingPayment.toFixed(2),
      monthlyPropertyTax: monthlyPropertyTax.toFixed(2),
      monthlyInsuranceHoa: monthlyInsuranceHoa.toFixed(2),
    };
  }

  if (sourceId === "mortgage-calculator" && targetId === "refinance-calculator") {
    const homePrice = Math.max(0, safeNumberValue(values.homePrice));
    const downPayment = Math.max(0, safeNumberValue(values.downPayment));
    const annualRate = Math.max(0, safeNumberValue(values.annualRate));
    const years = Math.max(1, Math.round(safeNumberValue(values.years)));
    const principal = Math.max(0, homePrice - downPayment);
    const remainingMonths = years * 12;
    return {
      currentBalance: principal.toFixed(0),
      currentRate: annualRate.toFixed(2),
      remainingMonths: remainingMonths.toString(),
      newRate: Math.max(0, annualRate - 0.75).toFixed(2),
      newMonths: remainingMonths.toString(),
      closingCosts: Math.max(2500, principal * 0.015).toFixed(0),
      cashOutAmount: "0",
      rollClosingCosts: "yes",
    };
  }

  if (sourceId === "loan-emi-calculator" && targetId === "debt-to-income-calculator") {
    const principal = Math.max(0, safeNumberValue(values.principal));
    const annualRate = Math.max(0, safeNumberValue(values.annualRate));
    const months = Math.max(1, safeNumberValue(values.months));
    const emi = estimateMonthlyPayment(principal, annualRate, months);
    return { monthlyPersonalLoanPayments: emi.toFixed(2) };
  }

  if (sourceId === "auto-loan-calculator" && targetId === "debt-to-income-calculator") {
    const vehiclePrice = Math.max(0, safeNumberValue(values.vehiclePrice));
    const downPayment = Math.max(0, safeNumberValue(values.downPayment));
    const tradeInValue = Math.max(0, safeNumberValue(values.tradeInValue));
    const salesTaxRate = Math.max(0, safeNumberValue(values.salesTaxRate));
    const dealerFees = Math.max(0, safeNumberValue(values.dealerFees));
    const annualRate = Math.max(0, safeNumberValue(values.annualRate));
    const months = Math.max(1, safeNumberValue(values.months));
    const taxableAmount = Math.max(0, vehiclePrice - tradeInValue);
    const salesTaxAmount = taxableAmount * (salesTaxRate / 100);
    const outTheDoor = vehiclePrice + salesTaxAmount + dealerFees;
    const financed = Math.max(0, outTheDoor - downPayment - tradeInValue);
    const monthlyCarPayment = estimateMonthlyPayment(financed, annualRate, months);
    return { monthlyCarPayment: monthlyCarPayment.toFixed(2) };
  }

  if (sourceId === "credit-card-payoff-calculator" && targetId === "debt-to-income-calculator") {
    return {
      monthlyCreditCardPayments: Math.max(0, safeNumberValue(values.monthlyPayment)).toFixed(2),
    };
  }

  if (sourceId === "debt-to-income-calculator" && targetId === "credit-card-payoff-calculator") {
    return {
      monthlyPayment: Math.max(25, safeNumberValue(values.monthlyCreditCardPayments)).toFixed(0),
      apr: "21.9",
    };
  }

  if (sourceId === "debt-to-income-calculator" && targetId === "mortgage-calculator") {
    const monthlyHousing = Math.max(
      0,
      safeNumberValue(values.monthlyHousingPayment) +
        safeNumberValue(values.monthlyPropertyTax) +
        safeNumberValue(values.monthlyInsuranceHoa),
    );
    const suggestedHomePrice = monthlyHousing > 0 ? monthlyHousing * 200 : 350000;
    return {
      homePrice: Math.round(suggestedHomePrice).toString(),
      downPayment: Math.round(suggestedHomePrice * 0.2).toString(),
      annualRate: "6.5",
      years: "30",
      annualPropertyTaxRate: "1.2",
      annualHomeInsurance: "1800",
      monthlyHoa: "0",
    };
  }

  if (sourceId === "refinance-calculator" && targetId === "debt-to-income-calculator") {
    const currentBalance = Math.max(0, safeNumberValue(values.currentBalance));
    const cashOutAmount = Math.max(0, safeNumberValue(values.cashOutAmount));
    const closingCosts = Math.max(0, safeNumberValue(values.closingCosts));
    const rollClosingCosts = String(values.rollClosingCosts ?? "yes").toLowerCase() !== "no";
    const newRate = Math.max(0, safeNumberValue(values.newRate));
    const newMonths = Math.max(1, safeNumberValue(values.newMonths));
    const principal = currentBalance + cashOutAmount + (rollClosingCosts ? closingCosts : 0);
    const monthlyHousingPayment = estimateMonthlyPayment(principal, newRate, newMonths);
    return {
      monthlyHousingPayment: monthlyHousingPayment.toFixed(2),
    };
  }

  if (sourceId === "salary-after-tax-calculator" && targetId === "savings-goal-calculator") {
    const annualSalary = Math.max(0, safeNumberValue(values.annualSalary));
    const federalTaxRate = Math.max(0, safeNumberValue(values.federalTaxRate));
    const stateTaxRate = Math.max(0, safeNumberValue(values.stateTaxRate));
    const retirementPercent = Math.max(0, safeNumberValue(values.retirementPercent));
    const monthlyBenefitsCost = Math.max(0, safeNumberValue(values.monthlyBenefitsCost));
    const grossMonthly = annualSalary / 12;
    const monthlyTaxes = grossMonthly * ((federalTaxRate + stateTaxRate) / 100);
    const monthlyRetirement = grossMonthly * (retirementPercent / 100);
    const netMonthly = grossMonthly - monthlyTaxes - monthlyRetirement - monthlyBenefitsCost;
    const targetMonthlySavings = Math.max(0, netMonthly * 0.2);
    return {
      targetAmount: Math.round(targetMonthlySavings * 36).toString(),
      currentSavings: "0",
      years: "3",
      annualReturn: "5",
    };
  }

  return null;
}

function buildSmartActionPlan(
  id: CalculatorId,
  values: Record<string, string>,
  resultRows: ResultRow[],
  currency: string,
): string[] {
  const formatMoney = (value: number) => formatCurrencyWithCode(value, currency);
  const plans: string[] = [];

  if (id === "debt-to-income-calculator") {
    const backEnd = getRowNumericValue(resultRows, "Back-end DTI (Total)") ?? 0;
    const targetBack = Math.max(0, safeNumberValue(values.targetBackEndDti));
    const debtReductionNeeded = getRowNumericValue(resultRows, "Debt Reduction Needed");
    const additionalCapacity = getRowNumericValue(resultRows, "Additional Debt Capacity");
    if (backEnd > targetBack) {
      plans.push(
        debtReductionNeeded !== null
          ? `Cut recurring debt by about ${formatMoney(debtReductionNeeded)} per month to reach your target back-end DTI.`
          : "Reduce recurring debt payments and avoid taking new debt until back-end DTI drops below target.",
      );
      plans.push("Attack credit-card minimums first, then personal loans, to unlock DTI headroom quickly.");
    } else {
      plans.push(
        additionalCapacity !== null
          ? `You still have about ${formatMoney(additionalCapacity)} monthly debt capacity under your target ratio.`
          : "Your current debt load is within target. Preserve this margin by limiting discretionary debt.",
      );
      plans.push("Keep total housing + debt fixed even if income rises, and direct the difference to reserves.");
    }
    return plans;
  }

  if (id === "credit-card-payoff-calculator") {
    const balance = Math.max(0, safeNumberValue(values.balance));
    const apr = Math.max(0, safeNumberValue(values.apr));
    const monthlyPayment = Math.max(1, safeNumberValue(values.monthlyPayment));
    const monthlyInterest = balance * (apr / 1200);
    const paymentPlusTen = monthlyPayment * 1.1;
    plans.push(
      `Increase payment from ${formatMoney(monthlyPayment)} to ${formatMoney(paymentPlusTen)} to shorten payoff and reduce interest drag.`,
    );
    plans.push(
      `Current first-month interest is about ${formatMoney(monthlyInterest)}; keep autopay above this level to keep principal shrinking.`,
    );
    return plans;
  }

  if (id === "loan-emi-calculator") {
    const principal = Math.max(0, safeNumberValue(values.principal));
    const months = Math.max(1, Math.round(safeNumberValue(values.months)));
    const extraPrincipal = Math.max(25, principal * 0.0025);
    plans.push(`Add ${formatMoney(extraPrincipal)} monthly toward principal to compress term and total interest.`);
    plans.push(`Before refinancing, compare your current tenor (${months} months) against a shorter term at similar EMI.`);
    return plans;
  }

  if (id === "auto-loan-calculator") {
    const vehiclePrice = Math.max(0, safeNumberValue(values.vehiclePrice));
    const downPayment = Math.max(0, safeNumberValue(values.downPayment));
    const tradeInValue = Math.max(0, safeNumberValue(values.tradeInValue));
    const annualRate = Math.max(0, safeNumberValue(values.annualRate));
    const months = Math.max(1, Math.round(safeNumberValue(values.months)));
    const targetUpfront = vehiclePrice * 0.2;
    const upfrontGap = Math.max(0, targetUpfront - (downPayment + tradeInValue));
    plans.push(
      upfrontGap > 0
        ? `Increase down payment/trade-in by about ${formatMoney(upfrontGap)} to approach 20% upfront and lower financed risk.`
        : "Your upfront cash position is strong; prioritize shorter terms or lower APR next.",
    );
    plans.push(
      `Compare ${months}-month financing against a shorter term and target APR under ${formatNumericValue(
        Math.max(0, annualRate - 1),
      )}% before signing.`,
    );
    return plans;
  }

  if (id === "refinance-calculator") {
    const monthlyDelta = getRowNumericValue(resultRows, "Monthly Payment Change") ?? 0;
    const breakEven = getRowNumericValue(resultRows, "Break-even Time");
    const lifetimeSavings = getRowNumericValue(resultRows, "Lifetime Savings") ?? 0;
    plans.push(
      monthlyDelta >= 0
        ? `Estimated monthly payment drops by about ${formatMoney(monthlyDelta)}; redirect this to principal or investments immediately.`
        : `Refinance increases payment by about ${formatMoney(Math.abs(monthlyDelta))}; only proceed if term reduction or other goals justify it.`,
    );
    plans.push(
      breakEven !== null && breakEven > 0
        ? `Break-even is around ${formatNumericValue(breakEven)} months. Keep the loan beyond that horizon to capture value.`
        : "No meaningful break-even under current assumptions. Revisit rate, term, and closing-cost structure.",
    );
    plans.push(
      `Lifetime impact estimate: ${lifetimeSavings >= 0 ? "save" : "spend"} about ${formatMoney(
        Math.abs(lifetimeSavings),
      )} versus staying in the current loan.`,
    );
    return plans;
  }

  if (id === "mortgage-calculator") {
    const homePrice = Math.max(0, safeNumberValue(values.homePrice));
    const downPayment = Math.max(0, safeNumberValue(values.downPayment));
    const targetDown = homePrice * 0.2;
    const downGap = Math.max(0, targetDown - downPayment);
    plans.push(
      downGap > 0
        ? `Increase down payment by about ${formatMoney(downGap)} to approach 20% and improve loan terms.`
        : "Your down payment is near or above 20%; focus next on total housing payment and emergency reserves.",
    );
    plans.push("Pressure-test housing cost at +1% rate to ensure affordability before committing.");
    return plans;
  }

  if (id === "savings-goal-calculator") {
    const requiredMonthly = getRowNumericValue(resultRows, "Required Monthly Savings") ?? 0;
    plans.push(
      `Automate at least ${formatMoney(requiredMonthly)} monthly to stay on track; run a second scenario with +10% contribution.`,
    );
    plans.push("Review progress monthly and redirect windfalls to this goal instead of extending timeline.");
    return plans;
  }

  if (id === "salary-after-tax-calculator") {
    const monthlyTakeHome = getRowNumericValue(resultRows, "Net Monthly Take-home") ?? 0;
    const monthlySavingsTarget = monthlyTakeHome * 0.2;
    plans.push(`Allocate ${formatMoney(monthlySavingsTarget)} (20% of monthly take-home) to savings/investment buckets first.`);
    plans.push("When pay increases, keep lifestyle fixed for one quarter and route the delta to debt and reserves.");
    return plans;
  }

  if (id === "freelance-rate-calculator") {
    const hourlyRate = getRowNumericValue(resultRows, "Target Hourly Rate") ?? 0;
    plans.push(`Quote at least ${formatMoney(hourlyRate)} hourly and include a revision cap in contracts.`);
    plans.push("Track non-billable hours weekly; if they exceed 30%, raise rates or narrow scope.");
    return plans;
  }

  return [
    "Save 2-3 scenarios and compare outcomes before making final decisions.",
    "Translate your preferred outcome into a monthly target and track it as a goal in this workspace.",
  ];
}

function humanizeCalculatorId(value: string): string {
  return value
    .split("-")
    .map((word) => (word === "emi" || word === "roi" || word === "vat" || word === "bmi" ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

export function CalculatorTool({ id }: { id: CalculatorId }) {
  const toolSession = useToolSession({
    toolKey: `calculator-${id}`,
    defaultSessionLabel: "Calculator workspace",
    newSessionPrefix: "calc",
  });
  const fields = calculatorFields[id];
  const supportsDisplayCurrency = CALCULATORS_WITH_DISPLAY_CURRENCY.has(id);
  const isFinanceCalculator = FINANCE_CALCULATORS.has(id);
  const defaultValues = useMemo(() => Object.fromEntries(fields.map((field) => [field.name, field.defaultValue])), [fields]);
  const storageKey = toolSession.storageKey(`utiliora-calculator-values-${id}`);
  const autoModeKey = toolSession.storageKey(`utiliora-calculator-auto-${id}`);
  const currencyStorageKey = toolSession.storageKey(`utiliora-calculator-currency-${id}`);
  const scenarioStorageKey = toolSession.storageKey(`utiliora-calculator-scenarios-${id}`);
  const comparisonStorageKey = toolSession.storageKey(`utiliora-calculator-compare-${id}`);
  const goalStorageKey = toolSession.storageKey(`utiliora-calculator-goal-${id}`);
  const legacyStorageKey = `utiliora-calculator-values-${id}`;
  const legacyAutoModeKey = `utiliora-calculator-auto-${id}`;
  const legacyCurrencyStorageKey = `utiliora-calculator-currency-${id}`;
  const legacyScenarioStorageKey = `utiliora-calculator-scenarios-${id}`;
  const legacyComparisonStorageKey = `utiliora-calculator-compare-${id}`;
  const legacyGoalStorageKey = `utiliora-calculator-goal-${id}`;
  const isCurrencyConverter = id === "currency-converter-calculator";
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(defaultValues);
  const [selectedCurrency, setSelectedCurrency] = useState("USD");
  const [currencyOptions, setCurrencyOptions] = useState<CurrencyOption[]>(INVOICE_LOCAL_CURRENCIES);
  const [, setCurrencySource] = useState("local-fallback");
  const [resultRows, setResultRows] = useState<ResultRow[]>(runCalculator(id, defaultValues, { currency: "USD" }));
  const [autoCalculate, setAutoCalculate] = useState(true);
  const [copyStatus, setCopyStatus] = useState("");
  const [showFullTable, setShowFullTable] = useState(false);
  const [rateStatus, setRateStatus] = useState("");
  const [rateMeta, setRateMeta] = useState<{ source: string; date: string } | null>(null);
  const [scenarioName, setScenarioName] = useState("");
  const [scenarios, setScenarios] = useState<CalculatorScenarioSnapshot[]>([]);
  const [comparisonScenarioIds, setComparisonScenarioIds] = useState<string[]>([]);
  const [goalConfig, setGoalConfig] = useState<CalculatorGoalConfig | null>(null);
  const [goalMetricLabel, setGoalMetricLabel] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDirection, setGoalDirection] = useState<GoalDirection>("at-most");
  const [selectedFinanceProfileId, setSelectedFinanceProfileId] = useState(FINANCE_PROFILE_PRESETS[0]?.id ?? "single");
  const presets = calculatorPresets[id] ?? [];
  const formatCalculatorCurrency = useCallback(
    (amount: number) => formatCurrencyValue(amount, selectedCurrency),
    [selectedCurrency],
  );

  const currencySelectOptions = useMemo(
    () => currencyOptions.map((currency) => ({ label: `${currency.code} - ${currency.name}`, value: currency.code })),
    [currencyOptions],
  );

  const renderFields = useMemo(() => {
    if (!isCurrencyConverter) return fields;
    return fields.map((field) => {
      if (field.name !== "fromCurrency" && field.name !== "toCurrency") return field;
      return {
        ...field,
        options: currencySelectOptions.length ? currencySelectOptions : field.options,
      };
    });
  }, [currencySelectOptions, fields, isCurrencyConverter]);

  const activeFinanceProfile = useMemo(
    () => FINANCE_PROFILE_PRESETS.find((profile) => profile.id === selectedFinanceProfileId) ?? FINANCE_PROFILE_PRESETS[0],
    [selectedFinanceProfileId],
  );

  const smartActionPlan = useMemo(
    () => buildSmartActionPlan(id, values, resultRows, selectedCurrency),
    [id, resultRows, selectedCurrency, values],
  );

  const funnelLinks = CALCULATOR_FUNNEL_LINKS[id] ?? [];

  useEffect(() => {
    setIsSessionHydrated(false);
    setValues(defaultValues);
    setSelectedCurrency("USD");
    setResultRows(runCalculator(id, defaultValues, { currency: "USD" }));
    setShowFullTable(false);
    setRateStatus("");
    setRateMeta(null);
    setScenarioName("");
    setScenarios([]);
    setComparisonScenarioIds([]);
    setGoalConfig(null);
    setGoalMetricLabel("");
    setGoalTarget("");
    setGoalDirection("at-most");
  }, [defaultValues, id]);

  useEffect(() => {
    if (!toolSession.isReady) return;
    setIsSessionHydrated(false);
    try {
      const useLegacyFallback = toolSession.sessionId === TOOL_SESSION_DEFAULT_ID;
      const savedValues =
        localStorage.getItem(storageKey) ??
        (useLegacyFallback ? localStorage.getItem(legacyStorageKey) : null);
      const savedAutoMode =
        localStorage.getItem(autoModeKey) ??
        (useLegacyFallback ? localStorage.getItem(legacyAutoModeKey) : null);
      const savedCurrency =
        localStorage.getItem(currencyStorageKey) ??
        (useLegacyFallback ? localStorage.getItem(legacyCurrencyStorageKey) : null);
      const nextValues: Record<string, string> = { ...defaultValues };
      let nextAutoCalculate = true;
      let nextCurrency = sanitizeCalculatorCurrencyCode(savedCurrency ?? undefined);

      if (savedValues) {
        const parsed = JSON.parse(savedValues) as Record<string, string>;
        Object.assign(nextValues, parsed);
      }
      if (savedAutoMode !== null) {
        nextAutoCalculate = savedAutoMode === "true";
      }

      const params = new URLSearchParams(window.location.search);
      const encodedState = params.get("state");
      if (encodedState) {
        const decoded = decodeBase64Url(encodedState);
        if (decoded) {
          try {
            const parsed = JSON.parse(decoded) as Partial<{
              values: Record<string, string>;
              currency: string;
              autoCalculate: boolean;
            }>;
            if (parsed.values && typeof parsed.values === "object") {
              Object.assign(nextValues, parsed.values);
            }
            if (typeof parsed.currency === "string") {
              nextCurrency = sanitizeCalculatorCurrencyCode(parsed.currency);
            }
            if (typeof parsed.autoCalculate === "boolean") {
              nextAutoCalculate = parsed.autoCalculate;
            }
          } catch {
            // Ignore malformed share payload and continue with saved/local values.
          }
        }
      }

      fields.forEach((field) => {
        const queryValue = params.get(field.name);
        if (queryValue !== null) {
          nextValues[field.name] = queryValue;
        }
      });
      const queryCurrency = params.get("displayCurrency");
      if (queryCurrency) {
        nextCurrency = sanitizeCalculatorCurrencyCode(queryCurrency);
      }

      setValues(nextValues);
      setAutoCalculate(nextAutoCalculate);
      setSelectedCurrency(nextCurrency);
      setResultRows(runCalculator(id, nextValues, { currency: nextCurrency }));
    } catch {
      // Ignore malformed storage values and continue with defaults.
    } finally {
      setIsSessionHydrated(true);
    }
  }, [
    autoModeKey,
    currencyStorageKey,
    defaultValues,
    fields,
    id,
    legacyAutoModeKey,
    legacyCurrencyStorageKey,
    legacyStorageKey,
    storageKey,
    toolSession.isReady,
    toolSession.sessionId,
  ]);

  useEffect(() => {
    try {
      const savedProfileId = localStorage.getItem(FINANCE_PROFILE_STORAGE_KEY);
      if (!savedProfileId) return;
      if (FINANCE_PROFILE_PRESETS.some((entry) => entry.id === savedProfileId)) {
        setSelectedFinanceProfileId(savedProfileId);
      }
    } catch {
      // Ignore storage failures.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FINANCE_PROFILE_STORAGE_KEY, selectedFinanceProfileId);
    } catch {
      // Ignore storage failures.
    }
  }, [selectedFinanceProfileId]);

  useEffect(() => {
    if (!toolSession.isReady) return;
    try {
      const useLegacyFallback = toolSession.sessionId === TOOL_SESSION_DEFAULT_ID;
      const savedScenarios =
        localStorage.getItem(scenarioStorageKey) ??
        (useLegacyFallback ? localStorage.getItem(legacyScenarioStorageKey) : null);
      const parsedScenarios = savedScenarios ? (JSON.parse(savedScenarios) as CalculatorScenarioSnapshot[]) : [];
      const normalizedScenarios = Array.isArray(parsedScenarios)
        ? parsedScenarios
            .filter((entry) => entry && typeof entry.id === "string" && typeof entry.label === "string")
            .slice(0, 30)
        : [];
      setScenarios(normalizedScenarios);

      const savedComparisonIds =
        localStorage.getItem(comparisonStorageKey) ??
        (useLegacyFallback ? localStorage.getItem(legacyComparisonStorageKey) : null);
      const parsedComparisonIds = savedComparisonIds ? (JSON.parse(savedComparisonIds) as string[]) : [];
      const allowedIds = new Set(normalizedScenarios.map((entry) => entry.id));
      const normalizedComparisonIds = Array.isArray(parsedComparisonIds)
        ? parsedComparisonIds.filter((entry) => typeof entry === "string" && allowedIds.has(entry)).slice(0, 2)
        : [];
      setComparisonScenarioIds(normalizedComparisonIds);

      const savedGoal =
        localStorage.getItem(goalStorageKey) ??
        (useLegacyFallback ? localStorage.getItem(legacyGoalStorageKey) : null);
      if (!savedGoal) {
        setGoalConfig(null);
        return;
      }
      const parsedGoal = JSON.parse(savedGoal) as Partial<CalculatorGoalConfig>;
      if (
        typeof parsedGoal.metricLabel !== "string" ||
        typeof parsedGoal.target !== "number" ||
        !Number.isFinite(parsedGoal.target) ||
        (parsedGoal.direction !== "at-most" && parsedGoal.direction !== "at-least")
      ) {
        setGoalConfig(null);
        return;
      }
      const normalizedGoal: CalculatorGoalConfig = {
        metricLabel: parsedGoal.metricLabel,
        target: parsedGoal.target,
        direction: parsedGoal.direction,
        lastReachedAt: typeof parsedGoal.lastReachedAt === "number" ? parsedGoal.lastReachedAt : null,
      };
      setGoalConfig(normalizedGoal);
      setGoalMetricLabel(normalizedGoal.metricLabel);
      setGoalTarget(normalizedGoal.target.toString());
      setGoalDirection(normalizedGoal.direction);
    } catch {
      setScenarios([]);
      setComparisonScenarioIds([]);
      setGoalConfig(null);
    }
  }, [
    comparisonStorageKey,
    goalStorageKey,
    legacyComparisonStorageKey,
    legacyGoalStorageKey,
    legacyScenarioStorageKey,
    scenarioStorageKey,
    toolSession.isReady,
    toolSession.sessionId,
  ]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(values));
      localStorage.setItem(autoModeKey, autoCalculate ? "true" : "false");
      localStorage.setItem(currencyStorageKey, selectedCurrency);
    } catch {
      // Ignore storage failures.
    }
  }, [
    autoCalculate,
    autoModeKey,
    currencyStorageKey,
    isSessionHydrated,
    selectedCurrency,
    storageKey,
    toolSession.isReady,
    values,
  ]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(scenarioStorageKey, JSON.stringify(scenarios.slice(0, 30)));
    } catch {
      // Ignore storage failures.
    }
  }, [isSessionHydrated, scenarioStorageKey, scenarios, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(comparisonStorageKey, JSON.stringify(comparisonScenarioIds.slice(0, 2)));
    } catch {
      // Ignore storage failures.
    }
  }, [comparisonScenarioIds, comparisonStorageKey, isSessionHydrated, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      if (!goalConfig) {
        localStorage.removeItem(goalStorageKey);
        return;
      }
      localStorage.setItem(goalStorageKey, JSON.stringify(goalConfig));
    } catch {
      // Ignore storage failures.
    }
  }, [goalConfig, goalStorageKey, isSessionHydrated, toolSession.isReady]);

  useEffect(() => {
    if (goalMetricLabel && resultRows.some((row) => row.label === goalMetricLabel)) return;
    if (!resultRows.length) return;
    setGoalMetricLabel(resultRows[0].label);
  }, [goalMetricLabel, resultRows]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const loadCurrencies = async () => {
      try {
        const response = await fetch("/api/currencies", { signal: controller.signal });
        if (!response.ok) throw new Error("Currency API unavailable");
        const payload = (await response.json()) as {
          ok?: boolean;
          source?: string;
          currencies?: Array<{ code?: string; name?: string }>;
        };
        const normalized = (payload.currencies ?? [])
          .filter((item) => item && typeof item === "object")
          .map((item) => ({
            code: typeof item.code === "string" ? item.code.trim().toUpperCase() : "",
            name: typeof item.name === "string" ? item.name.trim() : "",
          }))
          .filter((item) => CURRENCY_CODE_PATTERN.test(item.code) && item.name)
          .sort((left, right) => left.code.localeCompare(right.code));
        if (!normalized.length) throw new Error("No currencies returned");
        if (!cancelled) {
          setCurrencyOptions(mergeCurrencyOptions(normalized, INVOICE_AFRICAN_PRIORITY));
          setCurrencySource(payload.source || "api");
        }
      } catch {
        if (!cancelled) {
          setCurrencyOptions(INVOICE_LOCAL_CURRENCIES);
          setCurrencySource("local-fallback");
        }
      }
    };
    void loadCurrencies();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!supportsDisplayCurrency || !currencyOptions.length) return;
    if (currencyOptions.some((item) => item.code === selectedCurrency)) return;
    const fallbackCurrency = currencyOptions[0].code;
    setSelectedCurrency(fallbackCurrency);
    if (!autoCalculate) {
      setResultRows(runCalculator(id, values, { currency: fallbackCurrency }));
    }
  }, [autoCalculate, currencyOptions, id, selectedCurrency, supportsDisplayCurrency, values]);

  useEffect(() => {
    if (!isCurrencyConverter || !currencyOptions.length) return;
    const fallbackFrom = currencyOptions.find((item) => item.code === "USD")?.code ?? currencyOptions[0].code;
    const fallbackTo = currencyOptions.find((item) => item.code === "EUR")?.code ?? currencyOptions[Math.min(1, currencyOptions.length - 1)].code;
    let didChange = false;
    const nextValues = { ...values };
    if (!currencyOptions.some((item) => item.code === values.fromCurrency)) {
      nextValues.fromCurrency = fallbackFrom;
      didChange = true;
    }
    if (!currencyOptions.some((item) => item.code === values.toCurrency)) {
      nextValues.toCurrency = fallbackTo;
      didChange = true;
    }
    if (!didChange) return;
    setValues(nextValues);
    if (!autoCalculate) {
      setResultRows(runCalculator(id, nextValues, { currency: selectedCurrency }));
    }
  }, [autoCalculate, currencyOptions, id, isCurrencyConverter, selectedCurrency, values]);

  const calculate = useCallback(
    (
      trigger: "manual" | "auto" | "preset" | "reset" = "manual",
      nextValues: Record<string, string> = values,
    ) => {
      const rows = runCalculator(id, nextValues, { currency: selectedCurrency });
      setResultRows(rows);
      trackEvent("tool_calculate", { tool: id, trigger });
    },
    [id, selectedCurrency, values],
  );

  useEffect(() => {
    if (!autoCalculate) return;
    calculate("auto");
  }, [autoCalculate, calculate]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        calculate("manual");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [calculate]);

  const fetchLiveExchangeRate = useCallback(async () => {
    if (!isCurrencyConverter) return;
    const fromCurrency = sanitizeCalculatorCurrencyCode(values.fromCurrency);
    const toCurrency = sanitizeCalculatorCurrencyCode(values.toCurrency);
    if (!fromCurrency || !toCurrency) {
      setRateStatus("Choose both currencies first.");
      return;
    }

    if (fromCurrency === toCurrency) {
      const nextValues = { ...values, exchangeRate: "1" };
      setValues(nextValues);
      setRateMeta({ source: "local", date: new Date().toISOString().slice(0, 10) });
      setRateStatus("From and to currencies are identical. Rate set to 1.");
      if (!autoCalculate) {
        calculate("manual", nextValues);
      }
      return;
    }

    setRateStatus(`Fetching live rate ${fromCurrency} -> ${toCurrency}...`);
    try {
      const response = await fetch(
        `/api/exchange-rate?from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(toCurrency)}`,
      );
      if (!response.ok) throw new Error("Rate request failed");
      const payload = (await response.json()) as {
        ok?: boolean;
        source?: string;
        date?: string;
        rate?: number;
      };
      if (!payload.ok || typeof payload.rate !== "number" || !Number.isFinite(payload.rate) || payload.rate <= 0) {
        throw new Error("Invalid live rate payload");
      }
      const normalizedRate = payload.rate.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
      const nextValues = { ...values, exchangeRate: normalizedRate || payload.rate.toString() };
      setValues(nextValues);
      setRateMeta({
        source: payload.source ?? "api",
        date: payload.date ?? new Date().toISOString().slice(0, 10),
      });
      setRateStatus(`Live rate updated: 1 ${fromCurrency} = ${nextValues.exchangeRate} ${toCurrency}.`);
      trackEvent("calculator_live_rate_fetch", { tool: id, fromCurrency, toCurrency });
      if (!autoCalculate) {
        calculate("manual", nextValues);
      }
    } catch {
      setRateStatus("Live rate unavailable right now. You can still input your own exchange rate.");
    }
  }, [autoCalculate, calculate, id, isCurrencyConverter, values]);

  const swapConverterCurrencies = useCallback(() => {
    if (!isCurrencyConverter) return;
    const nextValues = {
      ...values,
      fromCurrency: values.toCurrency || "USD",
      toCurrency: values.fromCurrency || "EUR",
    };
    setValues(nextValues);
    setRateStatus("Swapped from and to currencies.");
    trackEvent("calculator_currency_swap", { tool: id });
    if (!autoCalculate) {
      calculate("manual", nextValues);
    }
  }, [autoCalculate, calculate, id, isCurrencyConverter, values]);

  const applyFinanceProfile = useCallback(() => {
    const profile = FINANCE_PROFILE_PRESETS.find((entry) => entry.id === selectedFinanceProfileId);
    if (!profile) {
      setCopyStatus("Selected profile was not found.");
      return;
    }
    const fieldNameSet = new Set(fields.map((field) => field.name));
    const entries = Object.entries(profile.values).filter(([name]) => fieldNameSet.has(name));
    if (!entries.length) {
      setCopyStatus(`${profile.label} has no mapped fields for this calculator.`);
      return;
    }
    const mappedValues = Object.fromEntries(entries);
    const nextValues = { ...values, ...mappedValues };
    setValues(nextValues);
    setCopyStatus(`Applied ${profile.label} profile (${entries.length} mapped fields).`);
    trackEvent("calculator_profile_apply", { tool: id, profile: profile.id, mappedFields: entries.length });
    if (!autoCalculate) {
      calculate("preset", nextValues);
    }
  }, [autoCalculate, calculate, fields, id, selectedFinanceProfileId, values]);

  const saveScenarioToVault = useCallback(() => {
    const label = sanitizeScenarioLabel(scenarioName) || `Scenario ${scenarios.length + 1}`;
    const snapshot: CalculatorScenarioSnapshot = {
      id: crypto.randomUUID(),
      label,
      createdAt: Date.now(),
      values: { ...values },
      currency: selectedCurrency,
    };
    setScenarios((current) => [snapshot, ...current].slice(0, 30));
    setScenarioName("");
    setCopyStatus(`Saved scenario "${label}".`);
    trackEvent("calculator_scenario_save", { tool: id });
  }, [id, scenarioName, scenarios.length, selectedCurrency, values]);

  const applyScenarioFromVault = useCallback(
    (scenario: CalculatorScenarioSnapshot) => {
      const nextValues = { ...defaultValues, ...scenario.values };
      const nextCurrency = sanitizeCalculatorCurrencyCode(scenario.currency || selectedCurrency);
      setValues(nextValues);
      setSelectedCurrency(nextCurrency);
      setCopyStatus(`Loaded scenario "${scenario.label}".`);
      trackEvent("calculator_scenario_apply", { tool: id });
      if (!autoCalculate) {
        setResultRows(runCalculator(id, nextValues, { currency: nextCurrency }));
      }
    },
    [autoCalculate, defaultValues, id, selectedCurrency],
  );

  const removeScenarioFromVault = useCallback((scenarioId: string) => {
    setScenarios((current) => current.filter((entry) => entry.id !== scenarioId));
    setComparisonScenarioIds((current) => current.filter((entry) => entry !== scenarioId));
    trackEvent("calculator_scenario_delete", { tool: id });
  }, [id]);

  const toggleScenarioComparison = useCallback(
    (scenarioId: string) => {
      if (comparisonScenarioIds.includes(scenarioId)) {
        setComparisonScenarioIds((current) => current.filter((entry) => entry !== scenarioId));
        return;
      }
      if (comparisonScenarioIds.length >= 2) {
        setCopyStatus("Compare mode supports 2 saved scenarios plus your current inputs.");
        return;
      }
      setComparisonScenarioIds((current) => [...current, scenarioId]);
    },
    [comparisonScenarioIds],
  );

  const openFunnelCalculator = useCallback(
    (targetId: CalculatorId, withCarryOver: boolean) => {
      let route = `/calculators/${targetId}`;
      if (withCarryOver) {
        const targetDefaults = Object.fromEntries(
          (calculatorFields[targetId] ?? []).map((field) => [field.name, field.defaultValue]),
        );
        const overlappingValues = Object.fromEntries(
          Object.entries(values).filter(([name]) => Object.prototype.hasOwnProperty.call(targetDefaults, name)),
        );
        const prefillValues = buildFunnelPrefillValues(id, targetId, values) ?? {};
        const nextValues = { ...targetDefaults, ...overlappingValues, ...prefillValues };
        const encodedState = encodeBase64Url(
          JSON.stringify({
            values: nextValues,
            currency: selectedCurrency,
            autoCalculate: true,
          }),
        );
        route = `${route}?state=${encodeURIComponent(encodedState)}`;
      }
      trackEvent("calculator_funnel_open", { tool: id, target: targetId, carryOver: withCarryOver ? "yes" : "no" });
      window.location.assign(route);
    },
    [id, selectedCurrency, values],
  );

  const insights = useMemo(
    () => getCalculatorInsights(id, values, { currency: selectedCurrency }),
    [id, selectedCurrency, values],
  );
  const loanSchedule = useMemo(() => {
    if (id === "loan-emi-calculator") {
      return getLoanAmortizationSchedule(values);
    }
    if (id === "auto-loan-calculator") {
      const vehiclePrice = Math.max(0, safeNumberValue(values.vehiclePrice));
      const downPayment = Math.max(0, safeNumberValue(values.downPayment));
      const tradeInValue = Math.max(0, safeNumberValue(values.tradeInValue));
      const salesTaxRate = Math.max(0, safeNumberValue(values.salesTaxRate));
      const dealerFees = Math.max(0, safeNumberValue(values.dealerFees));
      const annualRate = Math.max(0, safeNumberValue(values.annualRate));
      const months = Math.max(1, Math.round(safeNumberValue(values.months)));
      const taxableAmount = Math.max(0, vehiclePrice - tradeInValue);
      const salesTaxAmount = taxableAmount * (salesTaxRate / 100);
      const principal = Math.max(0, vehiclePrice + salesTaxAmount + dealerFees - downPayment - tradeInValue);
      return getLoanAmortizationSchedule({ principal, annualRate, months });
    }
    if (id === "refinance-calculator") {
      const currentBalance = Math.max(0, safeNumberValue(values.currentBalance));
      const cashOutAmount = Math.max(0, safeNumberValue(values.cashOutAmount));
      const closingCosts = Math.max(0, safeNumberValue(values.closingCosts));
      const rollClosingCosts = String(values.rollClosingCosts ?? "yes").toLowerCase() !== "no";
      const annualRate = Math.max(0, safeNumberValue(values.newRate));
      const months = Math.max(1, Math.round(safeNumberValue(values.newMonths)));
      const principal = currentBalance + cashOutAmount + (rollClosingCosts ? closingCosts : 0);
      return getLoanAmortizationSchedule({ principal, annualRate, months });
    }
    if (id === "mortgage-calculator") {
      const homePrice = Math.max(0, safeNumberValue(values.homePrice));
      const downPayment = Math.max(0, safeNumberValue(values.downPayment));
      const annualRate = Math.max(0, safeNumberValue(values.annualRate));
      const years = Math.max(1, Math.round(safeNumberValue(values.years)));
      const principal = Math.max(0, homePrice - downPayment);
      return getLoanAmortizationSchedule({ principal, annualRate, months: years * 12 });
    }
    return [];
  }, [id, values]);
  const compoundTimeline = useMemo(
    () => (id === "compound-interest-calculator" ? getCompoundGrowthTimeline(values) : []),
    [id, values],
  );
  const savingsTimeline = useMemo(
    () => (id === "savings-goal-calculator" ? getSavingsGoalTimeline(values) : []),
    [id, values],
  );
  const breakEvenScenarios = useMemo(
    () => (id === "break-even-calculator" ? getBreakEvenScenarios(values) : []),
    [id, values],
  );
  const dtiAffordabilityScenarios = useMemo(
    () => (id === "debt-to-income-calculator" ? getDtiAffordabilityScenarios(values) : []),
    [id, values],
  );

  const selectedComparisonScenarios = useMemo(
    () =>
      comparisonScenarioIds
        .map((scenarioId) => scenarios.find((entry) => entry.id === scenarioId) ?? null)
        .filter((entry): entry is CalculatorScenarioSnapshot => entry !== null),
    [comparisonScenarioIds, scenarios],
  );

  const comparisonColumns = useMemo(() => {
    const columns = [
      {
        id: "__current__",
        label: "Current",
        rows: runCalculator(id, values, { currency: selectedCurrency }),
      },
      ...selectedComparisonScenarios.map((scenario) => ({
        id: scenario.id,
        label: scenario.label,
        rows: runCalculator(id, scenario.values, { currency: selectedCurrency }),
      })),
    ];
    return columns.slice(0, 3);
  }, [id, selectedComparisonScenarios, selectedCurrency, values]);

  const comparisonRows = useMemo<CalculatorComparisonRow[]>(() => {
    if (comparisonColumns.length < 2) return [];
    const labels = new Set<string>();
    comparisonColumns.forEach((column) => {
      column.rows.forEach((row) => labels.add(row.label));
    });

    return [...labels].map((label) => {
      const valuesByColumn = comparisonColumns.map((column) => column.rows.find((row) => row.label === label)?.value ?? "—");
      const baseline = parseDisplayNumber(valuesByColumn[0]);
      const deltas = valuesByColumn.map((value, index) => {
        if (index === 0 || baseline === null) return null;
        const currentValue = parseDisplayNumber(value);
        return currentValue === null ? null : currentValue - baseline;
      });
      return {
        label,
        values: valuesByColumn,
        deltas,
      };
    });
  }, [comparisonColumns]);

  const goalEvaluation = useMemo(() => {
    if (!goalConfig) return null;
    const row = resultRows.find((entry) => entry.label === goalConfig.metricLabel);
    if (!row) {
      return {
        isValid: false,
        isReached: false,
        currentValue: null as number | null,
        delta: null as number | null,
      };
    }
    const currentValue = parseDisplayNumber(row.value);
    if (currentValue === null) {
      return {
        isValid: false,
        isReached: false,
        currentValue: null as number | null,
        delta: null as number | null,
      };
    }
    const delta = goalConfig.direction === "at-most" ? currentValue - goalConfig.target : goalConfig.target - currentValue;
    return {
      isValid: true,
      isReached: delta <= 0,
      currentValue,
      delta,
    };
  }, [goalConfig, resultRows]);

  useEffect(() => {
    if (!goalConfig || !goalEvaluation?.isReached || goalConfig.lastReachedAt) return;
    setGoalConfig((current) =>
      current ? { ...current, lastReachedAt: Date.now() } : current,
    );
    trackEvent("calculator_goal_reached", { tool: id, metric: goalConfig.metricLabel });
  }, [goalConfig, goalEvaluation, id]);

  const visibleLoanRows = showFullTable ? loanSchedule : loanSchedule.slice(0, 24);

  return (
    <section className="tool-surface">
      <ToolHeading icon={Calculator} title="Calculator workspace" subtitle={calculatorSubtitles[id]} />
      {isCurrencyConverter ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Currency rates</h3>
            <div className="button-row">
              <button className="action-button secondary" type="button" onClick={swapConverterCurrencies}>
                <RefreshCw size={15} />
                Swap
              </button>
              <button className="action-button secondary" type="button" onClick={() => void fetchLiveExchangeRate()}>
                <MonitorUp size={15} />
                Fetch live rate
              </button>
            </div>
          </div>
          {rateMeta ? (
            <p className="supporting-text">
              Last rate: {rateMeta.source} ({rateMeta.date}).
            </p>
          ) : null}
          {rateStatus ? <p className="supporting-text">{rateStatus}</p> : null}
        </div>
      ) : null}

      <div className="calc-layout">
        <div className="calc-inputs">
        {presets.length > 0 ? (
          <div className="preset-row">
            <span className="supporting-text">Quick presets:</span>
            {presets.map((preset) => (
              <button
                key={preset.label}
                className="chip-button"
                type="button"
                onClick={() => {
                  const nextValues = { ...values, ...preset.values };
                  setValues(nextValues);
                  setCopyStatus(`Applied preset: ${preset.label}`);
                  if (!autoCalculate) {
                    calculate("preset", nextValues);
                  }
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="field-grid">
          {supportsDisplayCurrency ? (
            <label className="field">
              <span>Currency</span>
              <select
                value={selectedCurrency}
                onChange={(event) => {
                  const nextCurrency = sanitizeCalculatorCurrencyCode(event.target.value);
                  setSelectedCurrency(nextCurrency);
                  if (!autoCalculate) {
                    setResultRows(runCalculator(id, values, { currency: nextCurrency }));
                  }
                }}
              >
                {currencySelectOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {renderFields.map((field) => (
            <label key={field.name} className="field">
              <span>{supportsDisplayCurrency ? formatCalculatorFieldLabel(field, selectedCurrency) : field.label}</span>
              {field.type === "select" ? (
                <select
                  value={values[field.name] ?? field.defaultValue}
                  onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                >
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                  {!field.options?.some((option) => option.value === (values[field.name] ?? field.defaultValue)) ? (
                    <option value={values[field.name] ?? field.defaultValue}>{values[field.name] ?? field.defaultValue}</option>
                  ) : null}
                </select>
              ) : (
                <input
                  type={field.type === "date" ? "date" : field.type === "text" ? "text" : "number"}
                  min={field.type === "number" ? field.min : undefined}
                  step={field.type === "number" ? field.step : undefined}
                  value={values[field.name] ?? field.defaultValue}
                  onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                />
              )}
              {field.helper ? <small className="supporting-text">{field.helper}</small> : null}
            </label>
          ))}
        </div>

        <div className="button-row">
          <button className="action-button" onClick={() => calculate("manual")} type="button">
            Calculate
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={() => {
              setValues(defaultValues);
              setCopyStatus("Reset to default values.");
              calculate("reset", defaultValues);
            }}
          >
            <RefreshCw size={15} />
            Reset
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(stringifyRows(resultRows));
              setCopyStatus(ok ? "Results copied to clipboard." : "Nothing to copy.");
            }}
          >
            <Copy size={15} />
            Copy results
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={async () => {
              const encoded = encodeBase64Url(
                JSON.stringify({
                  values,
                  currency: selectedCurrency,
                  autoCalculate,
                }),
              );
              const shareUrl = `${window.location.origin}${window.location.pathname}?state=${encoded}`;
              const ok = await copyTextToClipboard(shareUrl);
              setCopyStatus(ok ? "Share link copied." : "Could not copy share link.");
              if (ok) {
                trackEvent("calculator_share_link", { tool: id });
              }
            }}
          >
            <Link2 size={15} />
            Copy share link
          </button>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={autoCalculate}
              onChange={(event) => setAutoCalculate(event.target.checked)}
            />
            Auto-calculate
          </label>
        </div>
        </div>
        <div className="calc-results" aria-label="Results">
          <h3 className="calc-results-title">Results</h3>
        <ResultList rows={resultRows} />
          {copyStatus ? <p className="supporting-text" role="status">{copyStatus}</p> : null}
        </div>
      </div>

      <div className="mini-panel">
        <h3 className="mini-heading">
          <Sparkles size={15} />
          Insights
        </h3>
        <ul className="plain-list">
          {insights.map((insight) => (
            <li key={insight}>{insight}</li>
          ))}
        </ul>
      </div>

      {comparisonRows.length > 0 ? (
        <div className="mini-panel">
          <h3>Compare mode (A/B/C)</h3>
          <p className="supporting-text">Current scenario is baseline. Add up to two saved scenarios to compare against it.</p>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Metric</th>
                  {comparisonColumns.map((column) => (
                    <th key={column.id}>{column.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    {row.values.map((value, valueIndex) => (
                      <td key={`${row.label}-${valueIndex}`}>
                        <div>{value}</div>
                        {valueIndex > 0 && row.deltas[valueIndex] !== null ? (
                          <small className="supporting-text">
                            Δ {row.deltas[valueIndex]! >= 0 ? "+" : ""}
                            {formatNumericValue(row.deltas[valueIndex] ?? 0)}
                          </small>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {(id === "loan-emi-calculator" || id === "auto-loan-calculator" || id === "refinance-calculator" || id === "mortgage-calculator") && loanSchedule.length > 0 ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Amortization schedule</h3>
            <div className="button-row">
              <button
                className="action-button secondary"
                type="button"
                onClick={() => setShowFullTable((current) => !current)}
              >
                {showFullTable ? "Show first 24" : "Show full table"}
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  downloadCsv(
                    "loan-amortization.csv",
                    ["Month", "Payment", "Principal", "Interest", "Balance"],
                    loanSchedule.map((row) => [
                      row.period.toString(),
                      row.payment.toFixed(2),
                      row.principal.toFixed(2),
                      row.interest.toFixed(2),
                      row.balance.toFixed(2),
                    ]),
                  )
                }
              >
                <Download size={15} />
                CSV
              </button>
            </div>
          </div>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Payment</th>
                  <th>Principal</th>
                  <th>Interest</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {visibleLoanRows.map((row) => (
                  <tr key={`loan-row-${row.period}`}>
                    <td>{row.period}</td>
                    <td>{formatCalculatorCurrency(row.payment)}</td>
                    <td>{formatCalculatorCurrency(row.principal)}</td>
                    <td>{formatCalculatorCurrency(row.interest)}</td>
                    <td>{formatCalculatorCurrency(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {id === "compound-interest-calculator" && compoundTimeline.length > 0 ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Growth timeline</h3>
            <button
              className="action-button secondary"
              type="button"
              onClick={() =>
                downloadCsv(
                  "compound-growth-timeline.csv",
                  ["Years", "Value", "Gain"],
                  compoundTimeline.map((row) => [
                    row.periodYears.toString(),
                    row.value.toFixed(2),
                    row.gain.toFixed(2),
                  ]),
                )
              }
            >
              <Download size={15} />
              CSV
            </button>
          </div>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Years</th>
                  <th>Account Value</th>
                  <th>Total Gain</th>
                </tr>
              </thead>
              <tbody>
                {compoundTimeline.map((row) => (
                  <tr key={`growth-${row.periodYears}`}>
                    <td>{Number.isInteger(row.periodYears) ? row.periodYears : row.periodYears.toFixed(1)}</td>
                    <td>{formatCalculatorCurrency(row.value)}</td>
                    <td>{formatCalculatorCurrency(row.gain)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {id === "savings-goal-calculator" && savingsTimeline.length > 0 ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Savings projection timeline</h3>
            <button
              className="action-button secondary"
              type="button"
              onClick={() =>
                downloadCsv(
                  "savings-projection.csv",
                  ["Years", "Account Value", "Contributed", "Growth"],
                  savingsTimeline.map((row) => [
                    row.periodYears.toString(),
                    row.accountValue.toFixed(2),
                    row.contributed.toFixed(2),
                    row.growth.toFixed(2),
                  ]),
                )
              }
            >
              <Download size={15} />
              CSV
            </button>
          </div>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Years</th>
                  <th>Account Value</th>
                  <th>Contributed</th>
                  <th>Growth</th>
                </tr>
              </thead>
              <tbody>
                {savingsTimeline.map((row) => (
                  <tr key={`savings-${row.periodYears}`}>
                    <td>{Number.isInteger(row.periodYears) ? row.periodYears : row.periodYears.toFixed(1)}</td>
                    <td>{formatCalculatorCurrency(row.accountValue)}</td>
                    <td>{formatCalculatorCurrency(row.contributed)}</td>
                    <td>{formatCalculatorCurrency(row.growth)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {id === "break-even-calculator" && breakEvenScenarios.length > 0 ? (
        <div className="mini-panel">
          <h3>Price sensitivity scenarios</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Unit Price</th>
                  <th>Contribution</th>
                  <th>Break-even Units</th>
                  <th>Break-even Revenue</th>
                </tr>
              </thead>
              <tbody>
                {breakEvenScenarios.map((row, index) => {
                  const labels = ["-10%", "Current", "+10%", "+20%"];
                  return (
                    <tr key={`break-even-${labels[index]}`}>
                      <td>{labels[index] ?? `${index + 1}`}</td>
                      <td>{formatCalculatorCurrency(row.unitPrice)}</td>
                      <td>{formatCalculatorCurrency(row.contributionPerUnit)}</td>
                      <td>{Number.isFinite(row.units) ? formatNumericValue(row.units) : "Not reachable"}</td>
                      <td>{Number.isFinite(row.revenue) ? formatCalculatorCurrency(row.revenue) : "Not reachable"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {id === "debt-to-income-calculator" && dtiAffordabilityScenarios.length > 0 ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>DTI affordability scenarios</h3>
            <button
              className="action-button secondary"
              type="button"
              onClick={() =>
                downloadCsv(
                  "dti-affordability-scenarios.csv",
                  ["Scenario", "Front-end limit", "Back-end limit", "Max housing payment", "Max total debt", "Headroom", "Constraint"],
                  dtiAffordabilityScenarios.map((row) => [
                    row.label,
                    `${row.frontEndLimit}%`,
                    `${row.backEndLimit}%`,
                    row.maxHousingPayment.toFixed(2),
                    row.maxTotalDebt.toFixed(2),
                    row.headroom.toFixed(2),
                    row.constraint,
                  ]),
                )
              }
            >
              <Download size={15} />
              CSV
            </button>
          </div>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Limits (Front/Back)</th>
                  <th>Max Housing Payment</th>
                  <th>Max Total Debt</th>
                  <th>Headroom vs Current Housing</th>
                  <th>Constraint</th>
                </tr>
              </thead>
              <tbody>
                {dtiAffordabilityScenarios.map((row) => (
                  <tr key={`dti-${row.label}`}>
                    <td>{row.label}</td>
                    <td>
                      {row.frontEndLimit}% / {row.backEndLimit}%
                    </td>
                    <td>{formatCalculatorCurrency(row.maxHousingPayment)}</td>
                    <td>{formatCalculatorCurrency(row.maxTotalDebt)}</td>
                    <td>
                      {row.headroom >= 0 ? "+" : "-"}
                      {formatCalculatorCurrency(Math.abs(row.headroom))}
                    </td>
                    <td>{row.constraint}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {id === "freelance-rate-calculator" ? (
        <div className="mini-panel">
          <h3>Pricing quick view</h3>
          <ResultList
            rows={[
              {
                label: "Estimated hourly",
                value: resultRows.find((row) => row.label === "Target Hourly Rate")?.value ?? "--",
              },
              {
                label: "Estimated day rate (8h)",
                value: formatCalculatorCurrency((safeNumberValue(values.targetMonthlyIncome) + safeNumberValue(values.monthlyExpenses)) / Math.max(1, safeNumberValue(values.billableHoursPerMonth)) * (1 + safeNumberValue(values.desiredProfitPercent) / 100) * 8),
              },
              {
                label: "Estimated week rate (40h)",
                value: formatCalculatorCurrency((safeNumberValue(values.targetMonthlyIncome) + safeNumberValue(values.monthlyExpenses)) / Math.max(1, safeNumberValue(values.billableHoursPerMonth)) * (1 + safeNumberValue(values.desiredProfitPercent) / 100) * 40),
              },
            ]}
          />
        </div>
      ) : null}

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Smart action plan</h3>
          <button
            className="action-button secondary"
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(smartActionPlan.map((entry, index) => `${index + 1}. ${entry}`).join("\n"));
              setCopyStatus(ok ? "Action plan copied." : "Nothing to copy.");
            }}
          >
            <Copy size={15} />
            Copy plan
          </button>
        </div>
        <ul className="plain-list">
          {smartActionPlan.map((plan) => (
            <li key={plan}>{plan}</li>
          ))}
        </ul>
      </div>

      {funnelLinks.length ? (
        <div className="mini-panel">
          <h3>Continue with a related calculator</h3>
          <ul className="plain-list">
            {funnelLinks.map((link) => (
              <li key={`${id}-${link.id}-${link.label}`}>
                <strong>{link.label}</strong>: {link.description}
                <div className="button-row">
                  <button className="action-button secondary" type="button" onClick={() => openFunnelCalculator(link.id, false)}>
                    Open {humanizeCalculatorId(link.id)}
                  </button>
                  <button className="action-button secondary" type="button" onClick={() => openFunnelCalculator(link.id, true)}>
                    Open with my numbers
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <details className="tool-more">
        <summary>More tools: saved sessions, finance profile, goals &amp; scenario compare</summary>
        <ToolSessionControls
          sessionId={toolSession.sessionId}
          sessionLabel={toolSession.sessionLabel}
          sessions={toolSession.sessions}
          description="Each calculator workspace session is saved locally and linked to this calculator route."
          onSelectSession={(nextSessionId) => {
            toolSession.selectSession(nextSessionId);
            setCopyStatus("Switched calculator workspace session.");
          }}
          onCreateSession={() => {
            toolSession.createSession();
            setCopyStatus("Created a new calculator workspace session.");
          }}
          onRenameSession={(nextLabel) => toolSession.renameSession(nextLabel)}
        />

        {isFinanceCalculator && activeFinanceProfile ? (
          <div className="mini-panel">
            <div className="panel-head">
              <h3>Reusable finance profile</h3>
              <button className="action-button secondary" type="button" onClick={applyFinanceProfile}>
                <Sparkles size={15} />
                Apply profile
              </button>
            </div>
            <div className="field-grid">
              <label className="field">
                <span>Profile</span>
                <select value={selectedFinanceProfileId} onChange={(event) => setSelectedFinanceProfileId(event.target.value)}>
                  {FINANCE_PROFILE_PRESETS.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="supporting-text">{activeFinanceProfile.description}</p>
          </div>
        ) : null}

        <div className="mini-panel">
          <div className="panel-head">
            <h3>Goal tracker</h3>
            <div className="button-row">
              <button
                className="action-button secondary"
                type="button"
                onClick={() => {
                  const parsedTarget = Number(goalTarget);
                  if (!goalMetricLabel || !Number.isFinite(parsedTarget)) {
                    setCopyStatus("Choose a metric and a numeric goal target first.");
                    return;
                  }
                  const nextGoal: CalculatorGoalConfig = {
                    metricLabel: goalMetricLabel,
                    target: parsedTarget,
                    direction: goalDirection,
                    lastReachedAt: null,
                  };
                  setGoalConfig(nextGoal);
                  setCopyStatus(`Goal saved for "${goalMetricLabel}".`);
                  trackEvent("calculator_goal_save", { tool: id, metric: goalMetricLabel, direction: goalDirection });
                }}
              >
                Save goal
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() => {
                  setGoalConfig(null);
                  setGoalTarget("");
                  setCopyStatus("Goal cleared.");
                }}
              >
                Clear goal
              </button>
            </div>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>Metric</span>
              <select value={goalMetricLabel} onChange={(event) => setGoalMetricLabel(event.target.value)}>
                {resultRows.map((row) => (
                  <option key={row.label} value={row.label}>
                    {row.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Target value</span>
              <input type="number" value={goalTarget} onChange={(event) => setGoalTarget(event.target.value)} />
            </label>
            <label className="field">
              <span>Target direction</span>
              <select value={goalDirection} onChange={(event) => setGoalDirection(event.target.value as GoalDirection)}>
                <option value="at-most">Current value should be at most target</option>
                <option value="at-least">Current value should be at least target</option>
              </select>
            </label>
          </div>
          {goalConfig && goalEvaluation ? (
            <p className="supporting-text">
              {goalEvaluation.isValid
                ? `${goalEvaluation.isReached ? "Goal reached" : "Goal not reached"} | Current: ${
                    resultRows.find((row) => row.label === goalConfig.metricLabel)?.value ?? "--"
                  } | Target: ${goalConfig.target} | Delta: ${
                    goalEvaluation.delta !== null ? formatNumericValue(Math.abs(goalEvaluation.delta)) : "--"
                  }${goalConfig.lastReachedAt ? ` | Last reached: ${new Date(goalConfig.lastReachedAt).toLocaleString()}` : ""}`
                : "Selected goal metric is not numeric for this calculator output."}
            </p>
          ) : (
            <p className="supporting-text">Set one measurable target to keep this calculator outcome on track.</p>
          )}
        </div>

        <div className="mini-panel">
          <div className="panel-head">
            <h3>Scenario vault</h3>
            <button className="action-button secondary" type="button" onClick={saveScenarioToVault}>
              <Plus size={15} />
              Save current scenario
            </button>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>Scenario label</span>
              <input
                type="text"
                value={scenarioName}
                onChange={(event) => setScenarioName(event.target.value)}
                placeholder="e.g., Aggressive payoff plan"
              />
            </label>
          </div>
          {scenarios.length ? (
            <ul className="plain-list">
              {scenarios.slice(0, 12).map((scenario) => (
                <li key={scenario.id}>
                  <strong>{scenario.label}</strong> ({new Date(scenario.createdAt).toLocaleDateString()})
                  <div className="button-row">
                    <button className="action-button secondary" type="button" onClick={() => applyScenarioFromVault(scenario)}>
                      Load
                    </button>
                    <button
                      className="action-button secondary"
                      type="button"
                      onClick={() => toggleScenarioComparison(scenario.id)}
                    >
                      {comparisonScenarioIds.includes(scenario.id) ? "Remove from compare" : "Add to compare"}
                    </button>
                    <button className="action-button secondary" type="button" onClick={() => removeScenarioFromVault(scenario.id)}>
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="supporting-text">No saved scenarios yet. Save your current setup to build your comparison vault.</p>
          )}
        </div>
      </details>
    </section>
  );
}
