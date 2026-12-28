import { useState, useEffect } from 'react';
import { useConfigStore, setSelectedProvider, setSelectedModel, setRequestDelay, setParallelWorkers, setUseLocalModel, setLocalModelName, setLocalApiUrl, setProcessingMode } from '@/store/configStore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { codexLogout, codexSignIn, codexStatus, type CodexStatus } from '@/app/lib/tauri/tauri-commands';
import { fetchOpenRouterModels, fetchGeminiModels, fetchLocalModels, checkLocalModelConnection, refreshModelPricing, type ModelInfo } from '@/app/lib/models/modelFetcher';
import { ModelSelector } from './ModelSelector';

type Provider = 'gemini' | 'openrouter' | 'codex';

const ApiSettings = () => {
  const api = useConfigStore((state) => state.api);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [localModels, setLocalModels] = useState<ModelInfo[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isLoadingLocalModels, setIsLoadingLocalModels] = useState(false);
  const [localModelConnected, setLocalModelConnected] = useState(false);
  const [codex, setCodex] = useState<CodexStatus>({ connected: false, plan_usage_enabled: false });
  const [codexBusy, setCodexBusy] = useState(false);

  const providers = [
    // { value: 'openai', label: 'OpenAI' },
    { value: 'gemini', label: 'Google' },
    { value: 'openrouter', label: 'OpenRouter' },
    { value: 'codex', label: 'OpenAI Codex (ChatGPT plan)' },
  ];

  useEffect(() => {
    let cancelled = false;
    codexStatus()
      .then((status) => {
        if (!cancelled) setCodex(status);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCodexSignIn = async () => {
    setCodexBusy(true);
    try {
      setCodex(await codexSignIn());
      toast.success('Connected to ChatGPT for Codex usage.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setCodexBusy(false);
    }
  };

  const handleCodexLogout = async () => {
    await codexLogout();
    setCodex({ connected: false, plan_usage_enabled: false });
    if (api.selectedProvider === 'codex') setSelectedProvider('');
    toast.success('Disconnected from ChatGPT.');
  };

  // Check local model connection
  useEffect(() => {
    if (!api.localApiUrl) {
      setLocalModelConnected(false);
      return;
    }

    let cancelled = false;
    checkLocalModelConnection(api.localApiUrl).then((connected) => {
      if (!cancelled) setLocalModelConnected(connected);
    });
    return () => {
      cancelled = true;
    };
  }, [api.localApiUrl]);

  // Fetch local models when toggle is enabled
  useEffect(() => {
    let cancelled = false;

    if (!api.useLocalModel || !api.localApiUrl) {
      setLocalModels([]);
      setIsLoadingLocalModels(false);
      return;
    }

    const loadLocalModels = async () => {
      setIsLoadingLocalModels(true);
      try {
        const fetchedModels = await fetchLocalModels(api.localApiUrl);
        if (!cancelled) setLocalModels(fetchedModels);
      } catch (error) {
        if (cancelled) return;
        console.error('Error loading local models:', error);
        const message = error instanceof Error ? error.message : 'Failed to load local models';
        toast.error(message);
        setLocalModels([]);
      } finally {
        if (!cancelled) setIsLoadingLocalModels(false);
      }
    };

    loadLocalModels();
    return () => {
      cancelled = true;
    };
  }, [api.useLocalModel, api.localApiUrl]);

  // Fetch models when provider or keys change
  useEffect(() => {
    if (!api.selectedProvider) {
      setModels([]);
      return;
    }

    let cancelled = false;
    const loadModels = async () => {
      setIsLoadingModels(true);
      try {
        let fetchedModels: ModelInfo[] = [];

        switch (api.selectedProvider) {
          case 'gemini':
            fetchedModels = await fetchGeminiModels(api.apiKeys.gemini);
            break;
          case 'openrouter':
            fetchedModels = await fetchOpenRouterModels(api.apiKeys.openrouter);
            break;
          case 'codex':
            fetchedModels = await refreshModelPricing('codex');
            break;
          default:
            fetchedModels = [];
        }

        if (!cancelled) setModels(fetchedModels);
      } catch (error) {
        if (cancelled) return;
        console.error('Error loading models:', error);
        toast.error('Failed to load models');
        setModels([]);
      } finally {
        if (!cancelled) setIsLoadingModels(false);
      }
    };

    loadModels();
    return () => {
      cancelled = true;
    };
  }, [api.selectedProvider, api.apiKeys, codex.connected]);

  const handleTestConnection = async () => {
    const url = api.localApiUrl;
    if (!url) {
      toast.error('Please enter your local AI server URL first.');
      return;
    }
    const connected = await checkLocalModelConnection(url);
    if (useConfigStore.getState().api.localApiUrl === url) {
      setLocalModelConnected(connected);
    }
    if (connected) {
      toast.success('Local AI connection successful!');
    } else {
      toast.error('Could not connect to the local AI server. Make sure it is running and the URL is correct.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Use Local Model Toggle */}
      <div className="flex items-center justify-between p-4 bg-accent rounded-md">
        <div>
          <Label htmlFor="useLocalModel" className="text-base font-medium">
            Use Local Model
          </Label>
          <p className="text-xs text-gray-400 mt-1">
            Use a local AI model instead of cloud API
          </p>
        </div>
        <Switch
          id="useLocalModel"
          checked={api.useLocalModel}
          onCheckedChange={(checked) => {
            setUseLocalModel(checked);
            toast.success(checked ? 'Switched to local model' : 'Switched to API model');
          }}
        />
      </div>

      {/* Connection Status */}
      {api.useLocalModel && (
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${localModelConnected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-sm text-gray-500">
            {!api.localApiUrl
              ? 'Enter a local AI server URL'
              : localModelConnected
                ? 'Local AI connected'
                : 'Local AI not reachable'}
          </span>
          <Button variant="ghost" size="sm" onClick={handleTestConnection}>
            Test
          </Button>
        </div>
      )}

      {/* Conditional UI: Local Model or API Model */}
      {api.useLocalModel ? (
        // Local Model UI
        <div className="space-y-4">
          <div>
            <Label htmlFor="localApiUrl" className="text-base font-medium mb-2">Local AI Server URL</Label>
            <Input
              type="url"
              id="localApiUrl"
              value={api.localApiUrl}
              onChange={(e) => setLocalApiUrl(e.target.value)}
              placeholder="http://localhost:1234/v1"
            />
            <p className="text-xs text-gray-400 mt-1">
              e.g. <span className="font-mono">http://localhost:1234</span> — the <span className="font-mono">/v1</span> suffix is added automatically. Only vision-capable models (LM Studio shows a "vision" capability) can describe images.
            </p>
          </div>

          <div>
            <Label htmlFor="localModel" className="text-base font-medium mb-2">Local Model</Label>
            <ModelSelector
              models={localModels}
              value={api.localModelName}
              onValueChange={setLocalModelName}
              isLoading={isLoadingLocalModels}
              disabled={!localModelConnected || !api.localApiUrl}
              placeholder={
                !api.localApiUrl
                  ? "Enter a local AI server URL"
                  : !localModelConnected
                    ? "Local AI not connected"
                    : localModels.length === 0 && !isLoadingLocalModels
                      ? "No local models found"
                      : "Select a model"
              }
            />
          </div>

          {/* Processing Mode Toggle for Local Model */}
          <div className="pt-2 border-t">
            <div className="flex items-center justify-between mb-3">
              <div>
                <Label htmlFor="processingModeLocal" className="text-base font-medium">
                  Batch Processing Mode
                </Label>
                <p className="text-xs text-gray-400 mt-1">
                  {api.processingMode === 'sequential'
                    ? 'Sequential: Process images one at a time'
                    : 'Parallel: Process multiple images simultaneously'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Seq</span>
                <Switch
                  id="processingModeLocal"
                  checked={api.processingMode === 'parallel'}
                  onCheckedChange={(checked) => {
                    const newMode = checked ? 'parallel' : 'sequential';
                    setProcessingMode(newMode);
                    toast.success(`Processing mode changed to ${newMode}`);
                  }}
                />
                <span className="text-sm text-gray-500">Par</span>
              </div>
            </div>

            {/* Parallel Workers Slider (only show in parallel mode) */}
            {api.processingMode === 'parallel' && (
              <div className="mt-3 border-muted b">
                <Label htmlFor="parallelWorkersLocal" className="text-sm font-medium mb-2">
                  Parallel Workers: {api.parallelWorkers}
                </Label>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-600">1</span>
                  <input
                    type="range"
                    id="parallelWorkersLocal"
                    min={1}
                    max={5}
                    value={api.parallelWorkers}
                    onChange={(e) => {
                      setParallelWorkers(parseInt(e.target.value));
                    }}
                    className="flex-1 h-2 bg-muted rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="text-xs text-gray-400">5</span>
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  Applies immediately. Note: LM Studio / Ollama still queue server-side unless parallel slots (n_parallel) ≥ workers.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        // API Model UI
        <div className="space-y-4">
          {api.selectedProvider === 'codex' && (
            <div className="rounded-md border p-4 space-y-3">
              <div>
                <Label className="text-base font-medium">ChatGPT connection</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Uses the eligible ChatGPT plan allowance. Descify never falls back to API-key billing.
                </p>
              </div>
              {codex.connected ? (
                <div className="flex items-center justify-between gap-3">
                  <Badge variant="outline" className="text-green-600">Connected{codex.email ? ` · ${codex.email}` : ''}</Badge>
                  <Button variant="outline" size="sm" onClick={handleCodexLogout}>Log out</Button>
                </div>
              ) : (
                <Button onClick={handleCodexSignIn} disabled={codexBusy}>
                  {codexBusy ? 'Waiting for browser…' : 'Continue with ChatGPT'}
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                You will authenticate in your browser. Plan eligibility and remaining allowance are controlled by OpenAI; this app does not estimate or bypass limits.
              </p>
            </div>
          )}

          <div>
            <Label htmlFor="provider" className="text-base font-medium mb-2">Provider</Label>
            <Select onValueChange={(val) => setSelectedProvider(val as Provider)} value={api.selectedProvider || undefined}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a provider" />
              </SelectTrigger>
              <SelectContent className="ring-foreground/10">
                {providers.map((provider) => (
                  <SelectItem key={provider.value} value={provider.value}>
                    {provider.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="model" className="text-base font-medium mb-2">AI Model</Label>
            <ModelSelector
              models={models}
              value={api.selectedModel}
              onValueChange={setSelectedModel}
              isLoading={isLoadingModels}
              disabled={!api.selectedProvider}
              placeholder={
                !api.selectedProvider
                  ? "Select a provider first"
                  : models.length === 0 && !isLoadingModels
                    ? "No models available"
                    : "Select a model"
              }
            />
          </div>
          <div className="pt-5 border-t flex flex-row justify-between gap-2">
            <Label htmlFor="requestDelay" className="text-base font-medium mb-2">
              Request Delay (seconds)
            </Label>
            <div className="flex items-center gap-3">
              <Input
                type="number"
                id="requestDelay"
                value={api.requestDelay / 1000}
                placeholder="1"
                min={0}
                max={10}
                step={0.5}
                onChange={(e) => {
                  const seconds = parseFloat(e.target.value || '0');
                  if (Number.isFinite(seconds)) setRequestDelay(seconds * 1000);
                }}
                className="w-10"
              />
            </div>
          </div>

          {/* Processing Mode Toggle */}
          <div className="pt-2 border-t">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="processingMode" className="text-base font-medium">
                  Batch Processing Mode
                </Label>
                <p className="text-xs text-gray-600 mt-1">
                  {api.processingMode === 'sequential'
                    ? 'Sequential: Process images one at a time (safe for free APIs)'
                    : 'Parallel: Process multiple images simultaneously (faster for paid APIs)'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Sequential</span>
                <Switch
                  id="processingMode"
                  checked={api.processingMode === 'parallel'}
                  onCheckedChange={(checked) => {
                    const newMode = checked ? 'parallel' : 'sequential';
                    setProcessingMode(newMode);
                    toast.success(`Processing mode changed to ${newMode}`);
                  }}
                />
                <span className="text-sm text-gray-500">Parallel</span>
              </div>
            </div>

            {/* Parallel Workers Slider (only show in parallel mode) */}
            {api.processingMode === 'parallel' && (
              <div className="mt-3 ">
                <Label htmlFor="parallelWorkers" className="text-sm font-medium mt-2 mb-2">
                  Parallel Workers: {api.parallelWorkers}
                </Label>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-400">1</span>
                  <input
                    type="range"
                    id="parallelWorkers"
                    min={1}
                    max={5}
                    value={api.parallelWorkers}
                    onChange={(e) => {
                      setParallelWorkers(parseInt(e.target.value));
                    }}
                    className="flex-1 h-2 bg-muted rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="text-xs text-gray-400">5</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ApiSettings;
