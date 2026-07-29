import { useState } from "react";
import { useListTransactions, getListTransactionsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Copy, ExternalLink, Search } from "lucide-react";
import { toast } from "sonner";

export default function Transactions() {
  const { data: transactions, isLoading } = useListTransactions({ limit: 100 }, { query: { refetchInterval: 10000, queryKey: getListTransactionsQueryKey({ limit: 100 }) } });
  const [search, setSearch] = useState("");

  const filteredTxs = transactions?.filter(tx => 
    tx.tokenSymbol.toLowerCase().includes(search.toLowerCase()) || 
    tx.txHash.toLowerCase().includes(search.toLowerCase()) ||
    tx.walletAddress.toLowerCase().includes(search.toLowerCase())
  );

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Transaction Log</h1>
          <p className="text-muted-foreground text-sm font-mono mt-1">Live record of execution telemetry</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search hash, symbol, or node..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 font-mono bg-card"
          />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Timestamp</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Target Asset</TableHead>
                <TableHead>Executing Node</TableHead>
                <TableHead className="text-right">Amount In</TableHead>
                <TableHead className="text-right">Amount Out</TableHead>
                <TableHead className="text-right">Vol (LADY)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Hash</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-muted-foreground font-mono text-sm">
                    SYNCING_TELEMETRY...
                  </TableCell>
                </TableRow>
              ) : filteredTxs?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-muted-foreground font-mono text-sm">
                    NO_RECORDS_FOUND
                  </TableCell>
                </TableRow>
              ) : (
                filteredTxs?.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {new Date(tx.createdAt).toLocaleString(undefined, { 
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' 
                      })}
                    </TableCell>
                    <TableCell>
                      <Badge variant={tx.type === 'buy' ? 'default' : 'secondary'} className="uppercase text-[10px]">
                        {tx.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono font-bold">{tx.tokenSymbol}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {tx.walletAddress.slice(0, 6)}...{tx.walletAddress.slice(-4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {parseFloat(tx.amountIn).toLocaleString(undefined, {maximumFractionDigits: 4})}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {parseFloat(tx.amountOut).toLocaleString(undefined, {maximumFractionDigits: 4})}
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium text-primary">
                      {tx.volumeUsd ? parseFloat(tx.volumeUsd).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : '0.00'} LADY
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant={tx.status === 'confirmed' ? 'outline' : tx.status === 'failed' ? 'destructive' : 'secondary'}
                        className="border-primary/50 text-[10px]"
                        title={tx.errorMessage || undefined}
                      >
                        {tx.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground cursor-pointer hover:text-primary transition-colors"
                              onClick={() => copyToClipboard(tx.txHash, 'Tx Hash')}
                        >
                          {tx.txHash.slice(0, 8)}...
                        </span>
                        <Copy 
                          className="h-3 w-3 text-muted-foreground cursor-pointer hover:text-primary transition-colors" 
                          onClick={() => copyToClipboard(tx.txHash, 'Tx Hash')}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
