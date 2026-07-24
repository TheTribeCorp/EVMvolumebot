import { useState } from "react";
import { 
  useListTokens, 
  useAddToken, 
  useUpdateToken, 
  useRemoveToken,
  getListTokensQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Trash2, Plus, Coins } from "lucide-react";
import { toast } from "sonner";

export default function Tokens() {
  const queryClient = useQueryClient();
  const { data: tokens, isLoading } = useListTokens();
  const addToken = useAddToken();
  const updateToken = useUpdateToken();
  const removeToken = useRemoveToken();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newAddress, setNewAddress] = useState("");
  const [newSymbol, setNewSymbol] = useState("");
  const [newName, setNewName] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddress || !newSymbol || !newName) {
      toast.error("Please fill all required fields");
      return;
    }
    
    addToken.mutate({
      data: { address: newAddress, symbol: newSymbol, name: newName }
    }, {
      onSuccess: () => {
        toast.success("Token added to roster");
        queryClient.invalidateQueries({ queryKey: getListTokensQueryKey() });
        setIsAddOpen(false);
        setNewAddress("");
        setNewSymbol("");
        setNewName("");
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to add token");
      }
    });
  };

  const handleToggle = (id: number, currentActive: boolean) => {
    updateToken.mutate({
      id,
      data: { active: !currentActive }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTokensQueryKey() });
      }
    });
  };

  const handleRemove = (id: number) => {
    if (!confirm("Remove this token from the roster?")) return;
    removeToken.mutate({ id }, {
      onSuccess: () => {
        toast.success("Token removed");
        queryClient.invalidateQueries({ queryKey: getListTokensQueryKey() });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Token Roster</h1>
          <p className="text-muted-foreground text-sm font-mono mt-1">Manage target assets for volume generation</p>
        </div>
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="font-mono uppercase tracking-wider">
              <Plus className="mr-2 h-4 w-4" /> Add Target
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="font-mono uppercase tracking-widest text-primary">New Target Asset</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdd} className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="address" className="text-xs uppercase tracking-widest text-muted-foreground">Contract Address</Label>
                <Input 
                  id="address" 
                  value={newAddress} 
                  onChange={(e) => setNewAddress(e.target.value)} 
                  placeholder="0x..." 
                  className="font-mono text-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="symbol" className="text-xs uppercase tracking-widest text-muted-foreground">Symbol</Label>
                  <Input 
                    id="symbol" 
                    value={newSymbol} 
                    onChange={(e) => setNewSymbol(e.target.value)} 
                    placeholder="e.g. LADY" 
                    className="font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-xs uppercase tracking-widest text-muted-foreground">Name</Label>
                  <Input 
                    id="name" 
                    value={newName} 
                    onChange={(e) => setNewName(e.target.value)} 
                    placeholder="e.g. LadyChain" 
                  />
                </div>
              </div>
              <DialogFooter className="pt-4">
                <Button type="submit" disabled={addToken.isPending} className="w-full font-mono uppercase tracking-widest">
                  {addToken.isPending ? "Registering..." : "Register Asset"}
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
                <TableHead className="w-[80px]">Status</TableHead>
                <TableHead>Asset</TableHead>
                <TableHead>Contract</TableHead>
                <TableHead className="text-right">Vol Generated</TableHead>
                <TableHead className="text-right">Total Trades</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tokens?.map((token) => (
                <TableRow key={token.id}>
                  <TableCell>
                    <Switch 
                      checked={token.active} 
                      onCheckedChange={() => handleToggle(token.id, token.active)}
                      disabled={updateToken.isPending}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center border border-border">
                        <Coins className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <div className="font-bold font-mono">{token.symbol}</div>
                        <div className="text-xs text-muted-foreground">{token.name}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm text-muted-foreground">
                    {token.address.slice(0, 6)}...{token.address.slice(-4)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-primary">
                    ${parseFloat(token.totalVolumeGenerated).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {token.totalTrades.toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => handleRemove(token.id)}
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {tokens?.length === 0 && !isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground font-mono text-sm">
                    NO_ASSETS_REGISTERED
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
