import { useState, type ReactNode } from 'react';
import {
  DEFAULT_TIME_WEIGHTS,
  batna,
  compound,
  compoundBounds,
  formatNumber,
  optionPnl,
  timeBudget,
  type OptionPosition,
} from '../lib/toolbox';

/** 把输入框文本解析为有限数值；空值/非数值返回 null，由结果区显示占位符。 */
function toNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface NumberFieldProps {
  testId: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  step?: string;
  invalid?: boolean;
}

function NumberField({ testId, label, value, onChange, step = 'any', invalid = false }: NumberFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-slate-600">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        data-testid={testId}
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`rounded border p-2 ${
          invalid ? 'border-red-400 ring-1 ring-red-300' : 'border-slate-300'
        }`}
      />
    </label>
  );
}

function ResultBlock({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div
      data-testid={testId}
      role="status"
      className="space-y-1 rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"
    >
      {children}
    </div>
  );
}

export default function Toolbox() {
  // BATNA：保留价默认 0，样例只要求备选/现职两个输入即可得到差额 2000。
  const [alternative, setAlternative] = useState('');
  const [current, setCurrent] = useState('');
  const [walkAway, setWalkAway] = useState('0');

  // 复利：页面按百分数输入（4 表示 4%），计算前除以 100。
  const [principal, setPrincipal] = useState('');
  const [ratePercent, setRatePercent] = useState('');
  const [years, setYears] = useState('');

  // 期权（看涨）：long 买入 / short 卖出。
  const [strike, setStrike] = useState('');
  const [premium, setPremium] = useState('');
  const [spot, setSpot] = useState('');
  const [position, setPosition] = useState<OptionPosition>('long');

  // 时间预算：默认每周 5 小时、2 周、权重 0.5/0.3/0.2（TC-012 样例）。
  const [hoursPerWeek, setHoursPerWeek] = useState('');
  const [weeks, setWeeks] = useState('');
  const [weight1, setWeight1] = useState(String(DEFAULT_TIME_WEIGHTS[0]));
  const [weight2, setWeight2] = useState(String(DEFAULT_TIME_WEIGHTS[1]));
  const [weight3, setWeight3] = useState(String(DEFAULT_TIME_WEIGHTS[2]));

  const alternativeValue = toNumber(alternative);
  const currentValue = toNumber(current);
  const walkAwayValue = toNumber(walkAway);
  const batnaResult =
    alternativeValue !== null && currentValue !== null && walkAwayValue !== null
      ? batna(alternativeValue, currentValue, walkAwayValue)
      : null;

  const principalValue = toNumber(principal);
  const rateValue = toNumber(ratePercent);
  const yearsValue = toNumber(years);
  // F-008：年限 ≤0 拒绝计算并说明「年限需 ≥1」，结果区显示「—」，不复用上次结果；
  // 年化 >1000%、年限 >80 仅提示超出合理范围，仍按公式计算。
  const { yearsInvalid, rateOutOfRange, yearsOutOfRange } = compoundBounds(yearsValue, rateValue);
  const compoundResult =
    principalValue !== null && rateValue !== null && yearsValue !== null && !yearsInvalid
      ? compound(principalValue, rateValue / 100, yearsValue)
      : null;

  const strikeValue = toNumber(strike);
  const premiumValue = toNumber(premium);
  const spotValue = toNumber(spot);
  const optionResult =
    strikeValue !== null && premiumValue !== null && spotValue !== null
      ? optionPnl(strikeValue, premiumValue, spotValue, position)
      : null;

  const hoursValue = toNumber(hoursPerWeek);
  const weeksValue = toNumber(weeks);
  const weightValues = [toNumber(weight1), toNumber(weight2), toNumber(weight3)];
  const weightsValid = weightValues.every((value) => value !== null && value >= 0);
  const timeResult =
    hoursValue !== null && weeksValue !== null && weightsValid
      ? timeBudget(hoursValue, weeksValue, weightValues as number[])
      : null;

  return (
    <section data-testid="toolbox-page" className="mx-auto max-w-4xl space-y-8 px-4 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">工具箱</h1>
        <p className="text-sm text-slate-500">
          四个纯前端计算器：谈薪 BATNA、复利终值、看涨期权到期盈亏、时间预算分配。输入只在本页计算，不会上传。
        </p>
      </header>

      <article data-testid="toolbox-batna" className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">BATNA 谈判区间</h2>
        <p className="text-xs text-slate-500">
          差额 = 备选方案价值 − 现职价值；可接受区间从保留价到备选/现职较高者。
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <NumberField testId="batna-reservation" label="备选方案价值（元）" value={alternative} onChange={setAlternative} />
          <NumberField testId="batna-target" label="现职价值（元）" value={current} onChange={setCurrent} />
          <NumberField testId="batna-walkaway" label="保留价（元）" value={walkAway} onChange={setWalkAway} />
        </div>
        {batnaResult ? (
          <ResultBlock testId="batna-result">
            <p>差额：{formatNumber(batnaResult.gap)} 元</p>
            <p>
              可接受区间：{formatNumber(batnaResult.zopaLow)} – {formatNumber(batnaResult.zopaHigh)} 元；ZOPA
              宽度 {formatNumber(batnaResult.zopaWidth)} 元
            </p>
          </ResultBlock>
        ) : (
          <ResultBlock testId="batna-result">
            <p>—</p>
          </ResultBlock>
        )}
      </article>

      <article data-testid="toolbox-compound" className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">复利终值</h2>
        <p className="text-xs text-slate-500">终值 = 本金 × (1 + 年化)^年限，结果保留两位小数。</p>
        <div className="grid gap-3 md:grid-cols-3">
          <NumberField testId="compound-principal" label="本金（元）" value={principal} onChange={setPrincipal} />
          <NumberField testId="compound-rate" label="年化收益率（%）" value={ratePercent} onChange={setRatePercent} />
          <NumberField
            testId="compound-years"
            label="年限（年）"
            value={years}
            onChange={setYears}
            step="1"
            invalid={yearsInvalid}
          />
        </div>
        {yearsInvalid && <p className="text-sm text-red-600">年限需 ≥1，不复用上次结果。</p>}
        {rateOutOfRange && (
          <p
            data-testid="compound-rate-warning"
            className="rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-800"
          >
            超出合理范围：年化收益率 &gt; 1000%。结果仍按公式计算，仅作风险注记，请谨慎参考。
          </p>
        )}
        {yearsOutOfRange && (
          <p
            data-testid="compound-years-warning"
            className="rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-800"
          >
            超出合理范围：年限 &gt; 80 年。结果仍按公式计算，仅作风险注记，请谨慎参考。
          </p>
        )}
        {compoundResult ? (
          <ResultBlock testId="compound-result">
            <p>终值：{formatNumber(compoundResult.futureValue)} 元</p>
            <p>累计收益：{formatNumber(compoundResult.interest)} 元</p>
          </ResultBlock>
        ) : (
          <ResultBlock testId="compound-result">
            <p>—</p>
          </ResultBlock>
        )}
      </article>

      <article data-testid="toolbox-option" className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">看涨期权到期盈亏</h2>
        <p className="text-xs text-slate-500">
          到期盈亏 = max(标的价格 − 行权价, 0) − 权利金；卖出方向盈亏取反，盈亏平衡点 = 行权价 + 权利金。
        </p>
        <div className="grid gap-3 md:grid-cols-4">
          <NumberField testId="option-strike" label="行权价（元）" value={strike} onChange={setStrike} />
          <NumberField testId="option-premium" label="权利金（元）" value={premium} onChange={setPremium} />
          <NumberField testId="option-spot" label="到期标的价格（元）" value={spot} onChange={setSpot} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-slate-600">持仓方向</span>
            <select
              data-testid="option-position"
              aria-label="持仓方向"
              value={position}
              onChange={(event) => setPosition(event.target.value as OptionPosition)}
              className="rounded border border-slate-300 p-2"
            >
              <option value="long">买入（long）</option>
              <option value="short">卖出（short）</option>
            </select>
          </label>
        </div>
        {optionResult ? (
          <ResultBlock testId="option-result">
            <p>到期盈亏：{formatNumber(optionResult.pnl)} 元</p>
            <p>盈亏平衡点：{formatNumber(optionResult.breakeven)} 元</p>
          </ResultBlock>
        ) : (
          <ResultBlock testId="option-result">
            <p>—</p>
          </ResultBlock>
        )}
      </article>

      <article data-testid="toolbox-time" className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">时间预算分配</h2>
        <p className="text-xs text-slate-500">
          总时长 = 每周可用小时 × 周数，再按三项权重拆分；权重合计小于 1 时会提示未分配余量。
        </p>
        <div className="grid gap-3 md:grid-cols-5">
          <NumberField testId="time-hours" label="每周可用小时" value={hoursPerWeek} onChange={setHoursPerWeek} />
          <NumberField testId="time-weeks" label="周期（周）" value={weeks} onChange={setWeeks} step="1" />
          <NumberField testId="time-weight-1" label="权重一" value={weight1} onChange={setWeight1} step="0.1" />
          <NumberField testId="time-weight-2" label="权重二" value={weight2} onChange={setWeight2} step="0.1" />
          <NumberField testId="time-weight-3" label="权重三" value={weight3} onChange={setWeight3} step="0.1" />
        </div>
        {timeResult ? (
          <ResultBlock testId="time-result">
            <p data-testid="time-total">
              总时长：{formatNumber(timeResult.total)} 小时（每周 {formatNumber(hoursValue ?? 0)} 小时 ×{' '}
              {formatNumber(weeksValue ?? 0)} 周）
            </p>
            {timeResult.allocations.map((value, index) => (
              <p key={index} data-testid={`time-alloc-${index + 1}`}>
                事项{['一', '二', '三'][index] ?? index + 1}（权重 {formatNumber(timeResult.weights[index] ?? 0)}）：
                {formatNumber(value)} 小时
              </p>
            ))}
            {timeResult.unallocated > 0 && (
              <p className="text-amber-700">未分配余量：{formatNumber(timeResult.unallocated)} 小时</p>
            )}
          </ResultBlock>
        ) : (
          <ResultBlock testId="time-result">
            <p>—</p>
          </ResultBlock>
        )}
      </article>
    </section>
  );
}
