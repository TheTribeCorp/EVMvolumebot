import { 
  useGetBotStatus, 
  useStartBot, 
  useStopBot, 
  useGetStatsSummary, 
  useGetStatsChart,
  useListTransactions,
  getGetBotStatusQueryKey,
  getGetStatsSummaryQueryKey,
  getGetStatsChartQueryKey,
  getListTransactionsQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Play, Square, Activity, DollarSign, ArrowRightLeft, Layers, Wallet } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function Dashboard() {
  const { data: status } = useGetBotStatus({ query: { refetchInterval: 3000, queryKey: getGetBotStatusQueryKey() } });
  const { data: summary } = useGetStatsSummary({ query: { refetchInterval: 5000, queryKey: getGetStatsSummaryQueryKey() } });
  const { data: chartData } = useGetStatsChart(undefined, { query: { refetchInterval: 10000, queryKey: getGetStatsChartQueryKey() } });
  const { data: transactions } = useListTransactions({ limit: 10 }, { query: { refetchInterval: 5000, queryKey: getListTransactionsQueryKey({ limit: 10 }) } });

  const startBot = useStartBot();
  const stopBot = useStopBot();

  const isRunning = status?.running;

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Command Center</h1>
          <p className="text-muted-foreground text-sm font-mono mt-1">
            Session Trades: {status?.totalTradesThisSession || 0} | Active Sessions: {status?.activeSessions || 0}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Button 
            variant={isRunning ? "destructive" : "default"}
            size="lg"
            className="font-mono tracking-widest uppercase w-40"
            onClick={() => isRunning ? stopBot.mutate() : startBot.mutate()}
            disabled={startBot.isPending || stopBot.isPending}
          >
            {isRunning ? (
              <><Square className="mr-2 h-4 w-4 fill-current" /> Halt System</>
            ) : (
              <><Play className="mr-2 h-4 w-4 fill-current" /> Engage Bot</>
            )}
          </Button>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Volume (LADY)" value={`${summary?.totalVolumeUsd || '0.00'} LADY`} icon={DollarSign} />
        <StatCard title="24H Volume (LADY)" value={`${summary?.volume24hUsd || '0.00'} LADY`} icon={Activity} />
        <StatCard title="Total Trades" value={summary?.totalTrades?.toLocaleString() || '0'} icon={ArrowRightLeft} />
        <StatCard title="Active Targets" value={`${summary?.activeTokens || 0} Tokens / ${summary?.activeWallets || 0} Wallets`} icon={Layers} />
      </div>

      {/* Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium uppercase tracking-widest text-muted-foreground">Volume Pulse (24H)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] w-full">
            {chartData && chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorVolume" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis 
                    dataKey="timestamp" 
                    tickFormatter={(tick) => new Date(tick).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `$${value}`}
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                    labelFormatter={(label) => new Date(label).toLocaleString()}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="volumeUsd" 
                    stroke="hsl(var(--primary))" 
                    fillOpacity={1} 
                    fill="url(#colorVolume)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
                NO_DATA_AVAILABLE
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recent Transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium uppercase tracking-widest text-muted-foreground">Live Feed</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Token</TableHead>
                <TableHead>Wallet</TableHead>
                <TableHead className="text-right">Volume</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions?.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="font-mono text-xs">{new Date(tx.createdAt).toLocaleTimeString()}</TableCell>
                  <TableCell>
                    <Badge variant={tx.type === 'buy' ? 'default' : 'secondary'} className="uppercase text-[10px]">
                      {tx.type}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono">{tx.tokenSymbol}</TableCell>
                  <TableCell className="font-mono text-xs">{tx.walletAddress.slice(0, 6)}...{tx.walletAddress.slice(-4)}</TableCell>
                  <TableCell className="text-right font-mono">{tx.volumeUsd || '0.00'} LADY</TableCell>
                  <TableCell>
                    <Badge 
                      variant={tx.status === 'confirmed' ? 'outline' : tx.status === 'failed' ? 'destructive' : 'secondary'}
                      className="border-primary/50"
                    >
                      {tx.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {!transactions?.length && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center h-24 text-muted-foreground font-mono text-sm">AWAITING_TELEMETRY</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ title, value, icon: Icon }: { title: string, value: string, icon: any }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold font-mono tracking-tight">{value}</div>
      </CardContent>
    </Card>
  );
}
