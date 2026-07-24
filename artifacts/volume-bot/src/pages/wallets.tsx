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
import { Trash2, Plus, Wallet as WalletIcon, Key } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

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

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Node ID / Address</TableHead>
                <TableHead className="text-right">LADY Balance</TableHead>
                <TableHead className="text-right">Native Balance</TableHead>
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
  const { data: balance, isLoading } = useGetWalletBalance(wallet.id, { query: { refetchInterval: 10000, queryKey: getGetWalletBalanceQueryKey(wallet.id) } });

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
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-sm bg-accent flex items-center justify-center border border-border">
            <WalletIcon className="h-4 w-4 text-primary" />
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
          <span className="text-primary">{parseFloat(balance?.ladyBalance || '0').toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
        )}
      </TableCell>
      <TableCell className="text-right font-mono">
        {isLoading ? (
          <span className="text-muted-foreground">---</span>
        ) : (
          <span className="text-muted-foreground">{parseFloat(balance?.nativeBalance || '0').toLocaleString(undefined, {minimumFractionDigits: 4, maximumFractionDigits: 4})} NATIVE</span>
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
  );
}
