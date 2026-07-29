import { useState } from "react";
import { 
  useListWallets, 
  useAddWallet, 
  useRemoveWallet,
  useGetWalletBalance,
  getListWalletsQueryKey,
  getGetWalletBalanceQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Trash2, Plus, Wallet as WalletIcon, Key, ShieldAlert, ShieldCheck, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

const HODL_CA = "0xAa3fA02cF04A97343131E875081fd62aBD9B6515";
const LADY_SWAP_URL = `https://ladyswap.us/#/swap?outputCurrency=${HODL_CA}`;

export default function Wallets() {
  const queryClient = useQueryClient();
  const { data: wallets, isLoading } = useListWallets();
  const addWallet = useAddWallet();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newPrivateKey, setNewPrivateKey] = useState("");
  const [newLabel, setNewLabel] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrivateKey) {
      toast.error("Private key is required");
      return;
    }
    
    addWallet.mutate({
      data: { privateKey: newPrivateKey, label: newLabel || null }
    }, {
      onSuccess: () => {
        toast.success("Wallet connected securely");
        queryClient.invalidateQueries({ queryKey: getListWalletsQueryKey() });
        setIsAddOpen(false);
        setNewPrivateKey("");
        setNewLabel("");
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to add wallet");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fleet Nodes</h1>
          <p className="text-muted-foreground text-sm font-mono mt-1">Manage executing wallets and balances</p>
        </div>
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="font-mono uppercase tracking-wider">
              <Plus className="mr-2 h-4 w-4" /> Add Node
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="font-mono uppercase tracking-widest text-primary flex items-center gap-2">
                <Key className="h-4 w-4" /> New Execution Node
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdd} className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="pk" className="text-xs uppercase tracking-widest text-muted-foreground">Private Key (Hex)</Label>
                <Input 
                  id="pk" 
                  type="password"
                  value={newPrivateKey} 
                  onChange={(e) => setNewPrivateKey(e.target.value)} 
                  placeholder="0x..." 
                  className="font-mono"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="label" className="text-xs uppercase tracking-widest text-muted-foreground">Node Label (Optional)</Label>
                <Input 
                  id="label" 
                  value={newLabel} 
                  onChange={(e) => setNewLabel(e.target.value)} 
                  placeholder="e.g. Node Alpha" 
                />
              </div>
              <DialogFooter className="pt-4">
                <Button type="submit" disabled={addWallet.isPending} className="w-full font-mono uppercase tracking-widest">
                  {addWallet.isPending ? "Connecting..." : "Connect Node"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* HODL Gate info banner */}
      <div className="rounded-md border border-yellow-500/30 bg-yellow-500/5 px-4 py-3 flex items-start gap-3">
        <ShieldAlert className="h-4 w-4 text-yellow-400 mt-0.5 shrink-0" />
        <div className="text-xs font-mono text-yellow-300/80 leading-relaxed">
          <span className="font-bold text-yellow-400 uppercase tracking-widest">HODL Gate Active</span>
          {" — "}Each wallet must hold <span className="text-yellow-300 font-bold">≥ 10 HODL</span> to run volume. Wallets without sufficient HODL are automatically skipped by the bot engine.
          Wallets without HODL are automatically skipped by the bot engine.
          <div className="mt-1.5 flex items-center gap-3">
            <span className="text-muted-foreground">CA:</span>
            <code className="text-yellow-300">{HODL_CA}</code>
            <button
              onClick={() => { navigator.clipboard.writeText(HODL_CA); toast.success("CA copied"); }}
              className="text-muted-foreground hover:text-yellow-400 transition-colors"
              title="Copy CA"
            >
              <Copy className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Node ID / Address</TableHead>
                <TableHead className="text-right">LADY Balance</TableHead>
                <TableHead className="text-right">HODL Status</TableHead>
                <TableHead className="text-right">Total Trades</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {wallets?.map((wallet) => (
                <WalletRow key={wallet.id} wallet={wallet} />
              ))}
              {wallets?.length === 0 && !isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground font-mono text-sm">
                    NO_NODES_CONNECTED
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function WalletRow({ wallet }: { wallet: any }) {
  const queryClient = useQueryClient();
  const removeWallet = useRemoveWallet();
  const { data: balance, isLoading } = useGetWalletBalance(wallet.id, {
    query: { refetchInterval: 15000, queryKey: getGetWalletBalanceQueryKey(wallet.id) }
  });

  const hodlGated: boolean = balance?.hodlGated ?? false;
  const hodlBalance: string = balance?.hodlBalance ?? "0";
  const hodlLoaded = !isLoading && balance !== undefined;

  const handleRemove = () => {
    if (!confirm(`Disconnect node ${wallet.address.slice(0, 6)}?`)) return;
    removeWallet.mutate({ id: wallet.id }, {
      onSuccess: () => {
        toast.success("Node disconnected");
        queryClient.invalidateQueries({ queryKey: getListWalletsQueryKey() });
      }
    });
  };

  return (
    <>
      <TableRow className={!hodlLoaded ? "" : hodlGated ? "" : "bg-red-950/20"}>
        <TableCell>
          <div className="flex items-center gap-3">
            <div className={`h-8 w-8 rounded-sm flex items-center justify-center border ${
              !hodlLoaded ? "bg-accent border-border" :
              hodlGated ? "bg-green-950/40 border-green-700/40" : "bg-red-950/40 border-red-700/40"
            }`}>
              <WalletIcon className={`h-4 w-4 ${
                !hodlLoaded ? "text-primary" :
                hodlGated ? "text-green-400" : "text-red-400"
              }`} />
            </div>
            <div>
              <div className="font-bold font-mono text-sm">
                {wallet.label || `Node_${wallet.id.toString().padStart(3, '0')}`}
              </div>
              <div className="text-xs text-muted-foreground font-mono">
                {wallet.address}
              </div>
            </div>
          </div>
        </TableCell>
        <TableCell className="text-right font-mono">
          {isLoading ? (
            <span className="text-muted-foreground">FETCHING...</span>
          ) : (
            <span className="text-primary">
              {parseFloat(balance?.ladyBalance || '0').toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} LADY
            </span>
          )}
        </TableCell>
        <TableCell className="text-right">
          {!hodlLoaded ? (
            <span className="text-muted-foreground font-mono text-xs">---</span>
          ) : hodlGated ? (
            <div className="flex items-center justify-end gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-green-400" />
              <span className="font-mono text-xs text-green-400">
                {parseFloat(hodlBalance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} HODL
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
              <span className="font-mono text-xs text-red-400">NO HODL</span>
            </div>
          )}
        </TableCell>
        <TableCell className="text-right font-mono">
          {wallet.totalTradesExecuted.toLocaleString()}
        </TableCell>
        <TableCell>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={handleRemove}
            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            title="Disconnect Node"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </TableCell>
      </TableRow>

      {/* Inline buy-HODL prompt for ungated wallets */}
      {hodlLoaded && !hodlGated && (
        <TableRow className="hover:bg-transparent border-0">
          <TableCell colSpan={5} className="pt-0 pb-3 pl-14">
            <div className="rounded-md border border-red-700/30 bg-red-950/30 px-4 py-3 flex items-start gap-3">
              <ShieldAlert className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-mono text-red-300 font-semibold uppercase tracking-widest mb-1">
                  HODL Gate — Volume Blocked
                </p>
                <p className="text-xs text-muted-foreground font-mono leading-relaxed">
                  This wallet holds <span className="text-red-400 font-bold">{parseFloat(hodlBalance).toFixed(4)} HODL</span> — needs{" "}
                  <span className="text-white font-bold">≥ 10 HODL</span> to run volume.
                  Purchase HODL using the contract address below, then this wallet will be automatically unlocked on the next cycle.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground font-mono">CA:</span>
                    <code className="text-xs text-yellow-300 font-mono break-all">{HODL_CA}</code>
                    <button
                      onClick={() => { navigator.clipboard.writeText(HODL_CA); toast.success("CA copied"); }}
                      className="text-muted-foreground hover:text-yellow-400 transition-colors ml-1"
                      title="Copy contract address"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                  <a
                    href={LADY_SWAP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded border border-yellow-500/40 bg-yellow-500/10 px-3 py-1 text-xs font-mono font-semibold text-yellow-300 hover:bg-yellow-500/20 transition-colors uppercase tracking-widest"
                  >
                    Buy HODL on LadySwap <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
