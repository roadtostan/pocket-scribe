import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/formatCurrency';

interface TravelFinanceChartProps {
  budget: number | null;
  commitment: number;
  actualSpent: number;
  bookingPaid: number;
  outstanding: number;
}

interface ChartDatum {
  name: string;
  value: number;
  fill: string;
}

const compactCurrency = (value: number) =>
  new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

const ChartTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartDatum }> }) => {
  if (!active || !payload?.length) return null;
  const datum = payload[0].payload;
  return (
    <div className="rounded-md border bg-background px-3 py-2 text-sm shadow-sm">
      <p className="font-medium">{datum.name}</p>
      <p className="text-muted-foreground">{formatCurrency(datum.value)}</p>
    </div>
  );
};

const TravelFinanceChart = ({
  budget,
  commitment,
  actualSpent,
  bookingPaid,
  outstanding,
}: TravelFinanceChartProps) => {
  const data: ChartDatum[] = [
    ...(budget !== null ? [{ name: 'Budget', value: Number(budget), fill: 'hsl(var(--primary))' }] : []),
    { name: 'Committed', value: commitment, fill: '#A78BFA' },
    { name: 'Actual spent', value: actualSpent, fill: '#F87171' },
  ];
  const hasValues = data.some((datum) => datum.value > 0);

  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Budget vs. commitments vs. actual</CardTitle>
        <CardDescription>
          Commitments are planned booking costs. Actual spent counts linked expense transactions only.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasValues ? (
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12 }}
                  stroke="hsl(var(--muted-foreground))"
                  tickLine={false}
                />
                <YAxis
                  width={68}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(value: number) => `Rp ${compactCurrency(value)}`}
                  stroke="hsl(var(--muted-foreground))"
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'hsl(var(--muted) / 0.5)' }} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={72}>
                  {data.map((datum) => (
                    <Cell key={datum.name} fill={datum.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-[210px] items-center justify-center rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Add a trip budget, booking, or linked expense to see this comparison.
          </div>
        )}

        <div className="mt-4 grid gap-2 border-t pt-3 text-sm sm:grid-cols-2">
          <p className="text-muted-foreground">
            Paid toward bookings:{' '}
            <span className="font-medium text-foreground">{formatCurrency(bookingPaid)}</span>
          </p>
          <p className="text-muted-foreground">
            Outstanding obligations:{' '}
            <span className="font-medium text-foreground">{formatCurrency(outstanding)}</span>
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

export default TravelFinanceChart;
