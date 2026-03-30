import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import type { Database } from "@/integrations/supabase/types";

const setupProbeClient = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  },
);

export default function Auth() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [setupOpen, setSetupOpen] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"login" | "setup">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupFullName, setSignupFullName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupPasswordConfirm, setSignupPasswordConfirm] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSetupState() {
      const { data, error } = await setupProbeClient.rpc("is_initial_setup_open");

      if (!active) return;

      if (error) {
        console.error("Kon initial setup status niet laden", error);
        setSetupOpen(false);
        return;
      }

      const isOpen = !!data;
      setSetupOpen(isOpen);
      setMode(isOpen ? "setup" : "login");
    }

    loadSetupState();

    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword,
    });
    if (error) {
      toast.error(error.message);
    } else {
      navigate("/");
    }
    setLoading(false);
  };

  const handleCreateFirstUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (signupPassword.length < 6) {
      toast.error("Gebruik een wachtwoord van minstens 6 tekens.");
      return;
    }

    if (signupPassword !== signupPasswordConfirm) {
      toast.error("De wachtwoorden komen niet overeen.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email: signupEmail,
      password: signupPassword,
      options: {
        data: {
          full_name: signupFullName.trim(),
        },
      },
    });

    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    setLoginEmail(signupEmail);
    setLoginPassword("");
    setSetupOpen(false);
    setMode("login");
    setSignupPassword("");
    setSignupPasswordConfirm("");

    if (data.session) {
      toast.success("Beheerdersaccount aangemaakt.");
      navigate("/");
    } else {
      toast.success("Account aangemaakt. Bevestig je e-mail en log daarna in.");
    }

    setLoading(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2">
          <BrandLogo className="h-12 w-12" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">VastgoedMatch OS</h1>
          <p className="text-sm text-muted-foreground">Lead distributie voor verduurzaming</p>
        </div>

        <Card>
          <CardHeader className="space-y-3">
            <div>
              <CardTitle>Inloggen</CardTitle>
              <CardDescription>
                {setupOpen
                  ? "Dit project heeft nog geen beheerder. Maak hieronder eerst de eerste gebruiker aan."
                  : "Log in met een bestaand account voor VastgoedMatch OS."}
              </CardDescription>
            </div>

            {setupOpen && (
              <Alert>
                <AlertTitle>Eerste setup staat open</AlertTitle>
                <AlertDescription>
                  De eerste gebruiker van dit project krijgt automatisch de rol <span className="font-medium">super_admin</span>.
                </AlertDescription>
              </Alert>
            )}
          </CardHeader>

          <CardContent>
            {setupOpen === null ? (
              <div className="flex items-center justify-center py-6">
                <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              </div>
            ) : setupOpen ? (
              <Tabs value={mode} onValueChange={(value) => setMode(value as "login" | "setup")} className="space-y-4">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="setup">Eerste gebruiker</TabsTrigger>
                  <TabsTrigger value="login">Inloggen</TabsTrigger>
                </TabsList>

                <TabsContent value="setup">
                  <form onSubmit={handleCreateFirstUser} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="signup-full-name">Volledige naam</Label>
                      <Input
                        id="signup-full-name"
                        value={signupFullName}
                        onChange={(e) => setSignupFullName(e.target.value)}
                        placeholder="Jouw naam"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-email">Email</Label>
                      <Input
                        id="signup-email"
                        type="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="naam@bedrijf.be"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-password">Wachtwoord</Label>
                      <Input
                        id="signup-password"
                        type="password"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Minstens 6 tekens"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-password-confirm">Bevestig wachtwoord</Label>
                      <Input
                        id="signup-password-confirm"
                        type="password"
                        value={signupPasswordConfirm}
                        onChange={(e) => setSignupPasswordConfirm(e.target.value)}
                        placeholder="Herhaal je wachtwoord"
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading}>
                      {loading ? "Bezig..." : "Beheerdersaccount aanmaken"}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="login-email">Email</Label>
                      <Input
                        id="login-email"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="login-password">Wachtwoord</Label>
                      <Input
                        id="login-password"
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading}>
                      {loading ? "Bezig..." : "Inloggen"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Wachtwoord</Label>
                  <Input
                    id="login-password"
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Bezig..." : "Inloggen"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
