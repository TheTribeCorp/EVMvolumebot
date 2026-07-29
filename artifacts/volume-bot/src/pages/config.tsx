import { useState, useEffect, useRef } from "react";
import { 
  useGetBotConfig, 
  useUpdateBotConfig,
  getGetBotConfigQueryKey,
  BotConfigInputRouterVersion
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Save, Settings2 } from "lucide-react";

export default function Config() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useGetBotConfig();
  const updateConfig = useUpdateBotConfig();

  const [formData, setFormData] = useState({
    ladyBudgetPerCycle: "",
    minTradeAmount: "",
    maxTradeAmount: "",
    tradeIntervalSeconds: 0,
    slippageTolerance: 0,
    marketCapTarget: "",
    volumeTarget: "",
    routerVersion: BotConfigInputRouterVersion.v2 as BotConfigInputRouterVersion
  });

  const initialized = useRef(false);

  useEffect(() => {
    if (config && !initialized.current) {
      setFormData({
        ladyBudgetPerCycle: config.ladyBudgetPerCycle || "",
        minTradeAmount: config.minTradeAmount || "",
        maxTradeAmount: config.maxTradeAmount || "",
        tradeIntervalSeconds: config.tradeIntervalSeconds || 30,
        slippageTolerance: config.slippageTolerance || 100,
        marketCapTarget: config.marketCapTarget || "",
        volumeTarget: config.volumeTarget || "",
        routerVersion: config.routerVersion as BotConfigInputRouterVersion
      });
      initialized.current = true;
    }
  }, [config]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: ["tradeIntervalSeconds", "slippageTolerance"].includes(name) 
        ? (value === "" ? 0 : Number(value)) 
        : value
    }));
  };

  const handleSelectChange = (value: BotConfigInputRouterVersion) => {
    setFormData(prev => ({ ...prev, routerVersion: value }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateConfig.mutate({
      data: {
        ...formData,
        marketCapTarget: formData.marketCapTarget || null,
        volumeTarget: formData.volumeTarget || null
      }
    }, {
      onSuccess: () => {
        toast.success("Configuration updated successfully");
        queryClient.invalidateQueries({ queryKey: getGetBotConfigQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to save configuration");
      }
    });
  };

  if (isLoading) {
    return <div className="font-mono text-sm text-muted-foreground p-8">LOADING_CONFIG...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Execution Parameters</h1>
        <p className="text-muted-foreground text-sm font-mono mt-1">Configure trading algorithms and constraints</p>
      </div>

      <form onSubmit={handleSave}>
        <Card className="border-primary/20">
          <CardHeader className="border-b border-border/50 bg-muted/20">
            <CardTitle className="text-sm font-medium uppercase tracking-widest flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" /> Core Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-8 p-6">
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="ladyBudgetPerCycle" className="text-xs uppercase tracking-widest text-muted-foreground">LADY Budget Per Cycle</Label>
                <Input 
                  id="ladyBudgetPerCycle" 
                  name="ladyBudgetPerCycle"
                  value={formData.ladyBudgetPerCycle} 
                  onChange={handleChange} 
                  className="font-mono text-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="minTradeAmount" className="text-xs uppercase tracking-widest text-muted-foreground">Min Trade Amount</Label>
                  <Input 
                    id="minTradeAmount" 
                    name="minTradeAmount"
                    value={formData.minTradeAmount} 
                    onChange={handleChange} 
                    className="font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxTradeAmount" className="text-xs uppercase tracking-widest text-muted-foreground">Max Trade Amount</Label>
                  <Input 
                    id="maxTradeAmount" 
                    name="maxTradeAmount"
                    value={formData.maxTradeAmount} 
                    onChange={handleChange} 
                    className="font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="tradeIntervalSeconds" className="text-xs uppercase tracking-widest text-muted-foreground">Interval (Seconds)</Label>
                  <Input 
                    id="tradeIntervalSeconds" 
                    name="tradeIntervalSeconds"
                    type="number"
                    value={formData.tradeIntervalSeconds} 
                    onChange={handleChange} 
                    className="font-mono"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="slippageTolerance" className="text-xs uppercase tracking-widest text-muted-foreground">Slippage (BPS)</Label>
                  <Input 
                    id="slippageTolerance" 
                    name="slippageTolerance"
                    type="number"
                    value={formData.slippageTolerance} 
                    onChange={handleChange} 
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="routerVersion" className="text-xs uppercase tracking-widest text-muted-foreground">Router Version</Label>
                <Select value={formData.routerVersion} onValueChange={handleSelectChange}>
                  <SelectTrigger className="font-mono">
                    <SelectValue placeholder="Select Router" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={BotConfigInputRouterVersion.v2} className="font-mono">Uniswap V2</SelectItem>
                    <SelectItem value={BotConfigInputRouterVersion.v2alt} className="font-mono">SushiSwap V2 / Alt</SelectItem>
                    <SelectItem value={BotConfigInputRouterVersion.v3} className="font-mono">Uniswap V3</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 pt-4 border-t border-border/50">
                <Label htmlFor="marketCapTarget" className="text-xs uppercase tracking-widest text-muted-foreground">Market Cap Target (LADY) - Optional</Label>
                <Input 
                  id="marketCapTarget" 
                  name="marketCapTarget"
                  value={formData.marketCapTarget} 
                  onChange={handleChange} 
                  placeholder="0.00"
                  className="font-mono"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="volumeTarget" className="text-xs uppercase tracking-widest text-muted-foreground">Volume Target (LADY) - Optional</Label>
                <Input 
                  id="volumeTarget" 
                  name="volumeTarget"
                  value={formData.volumeTarget} 
                  onChange={handleChange} 
                  placeholder="0.00"
                  className="font-mono"
                />
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t border-border/50 bg-muted/10 p-6 flex justify-end">
            <Button type="submit" disabled={updateConfig.isPending} size="lg" className="font-mono uppercase tracking-widest min-w-[200px]">
              <Save className="mr-2 h-4 w-4" />
              {updateConfig.isPending ? "Commiting..." : "Commit Settings"}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
