import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Loader2, Trash2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceId } from "@/lib/device";
import wildDogLogo from "@/assets/wild-dog-logo.png";

interface Guest {
  id: string;
  name: string;
  context: string | null;
  question_style: string;
  question_count: number;
  created_at: string;
}

const STYLES = [
  { value: "conversational", label: "Conversational" },
  { value: "topical", label: "Topical & structured" },
  { value: "rapid", label: "Rapid-fire" },
  { value: "deep", label: "Deep & probing" },
];

export default function Index() {
  const navigate = useNavigate();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState("");
  const [context, setContext] = useState("");
  const [style, setStyle] = useState("conversational");
  const [count, setCount] = useState(10);
  const [notes, setNotes] = useState("");
  const [urlsText, setUrlsText] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [opts, setOpts] = useState({
    turning_points: true,
    industry_facts: true,
    viral: true,
    debatable: true,
  });

  const deviceId = getDeviceId();

  useEffect(() => {
    document.title = "Wild Dog — Podcast Guest Prep";
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", "Wild Dog: AI-powered guest research and interview question generator for podcasters.");
    loadGuests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadGuests() {
    setLoading(true);
    const { data, error } = await supabase
      .from("guests")
      .select("id, name, context, question_style, question_count, created_at")
      .eq("device_id", deviceId)
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Failed to load", description: error.message, variant: "destructive" });
    } else {
      setGuests(data ?? []);
    }
    setLoading(false);
  }

  async function createGuest(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const sourceUrls = urlsText
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));
      const topicTags = tagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const { data: guest, error } = await supabase
        .from("guests")
        .insert({
          device_id: deviceId,
          name: name.trim(),
          context: context.trim() || null,
          question_style: style,
          question_count: count,
          notes: notes.trim() || null,
          source_urls: sourceUrls,
          topic_tags: topicTags,
          briefing_options: opts,
        })
        .select()
        .single();
      if (error) throw error;

      // Kick off research
      const { data: result, error: fnErr } = await supabase.functions.invoke("research-guest", {
        body: {
          name: guest.name,
          context: guest.context,
          style,
          count,
          notes: notes.trim() || null,
          source_urls: sourceUrls,
          topic_tags: topicTags,
          briefing_options: opts,
        },
      });
      if (fnErr) throw fnErr;
      if (result?.error) throw new Error(result.error);

      await supabase.from("guests").update({ research: result.research }).eq("id", guest.id);
      const rows = (result.questions as string[]).map((text, i) => ({
        guest_id: guest.id,
        text,
        position: i,
      }));
      await supabase.from("questions").insert(rows);

      setOpen(false);
      setName("");
      setContext("");
      setNotes("");
      setUrlsText("");
      setTagsText("");
      navigate(`/guest/${guest.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      toast({ title: "Couldn't prep guest", description: msg, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }

  async function deleteGuest(id: string) {
    if (!confirm("Delete this guest?")) return;
    const { error } = await supabase.from("guests").delete().eq("id", id);
    if (error) toast({ title: "Failed", description: error.message, variant: "destructive" });
    else setGuests((g) => g.filter((x) => x.id !== id));
  }

  return (
    <div className="min-h-screen bg-gradient-surface">
      <header className="border-b border-border/40 backdrop-blur-sm sticky top-0 z-10 bg-background/80">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src={wildDogLogo} alt="Wild Dog logo" className="h-11 w-11 object-contain drop-shadow-[0_0_12px_hsl(var(--primary)/0.5)]" />
            <div>
              <h1 className="font-display text-xl leading-none">Wild Dog</h1>
              <p className="text-[11px] text-muted-foreground mt-0.5">Guest Prep · by Sridhar Japamala</p>
            </div>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="rounded-full shadow-glow">
                <Plus className="h-4 w-4" />
                New
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">New guest</DialogTitle>
              </DialogHeader>
              <form onSubmit={createGuest} className="space-y-4 mt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="name">Guest name</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lex Fridman" autoFocus required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="context">Context (optional)</Label>
                  <Textarea id="context" value={context} onChange={(e) => setContext(e.target.value)} placeholder="e.g. AI researcher, host of Lex Fridman Podcast" rows={2} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="notes">Your notes about this guest (optional)</Label>
                  <Textarea
                    id="notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={"Anything you know:\n- met them at X\n- they hate question Y\n- recently launched ___"}
                    rows={3}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="urls">URLs to research (optional)</Label>
                  <Textarea
                    id="urls"
                    value={urlsText}
                    onChange={(e) => setUrlsText(e.target.value)}
                    placeholder={"One per line — articles, blogs, YouTube video pages\nhttps://example.com/interview\nhttps://youtube.com/watch?v=..."}
                    rows={3}
                  />
                  <p className="text-[11px] text-muted-foreground">AI will scrape these and use them as primary sources.</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="tags">Topic tags (optional)</Label>
                  <Input
                    id="tags"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="e.g. AI ethics, India startups, longevity"
                  />
                  <p className="text-[11px] text-muted-foreground">Comma-separated. Biases questions toward these angles.</p>
                </div>

                <div className="space-y-2">
                  <Label>Briefing sections</Label>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {([
                      ["turning_points", "Life turning points"],
                      ["industry_facts", "Industry fun facts"],
                      ["viral", "Viral / hook questions"],
                      ["debatable", "Debatable / hot-take Qs"],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={opts[key]}
                          onCheckedChange={(v) => setOpts((o) => ({ ...o, [key]: !!v }))}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Style</Label>
                    <Select value={style} onValueChange={setStyle}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STYLES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="count"># Questions</Label>
                    <Input id="count" type="number" min={5} max={25} value={count} onChange={(e) => setCount(parseInt(e.target.value) || 10)} />
                  </div>
                </div>
                <Button type="submit" disabled={creating} className="w-full rounded-full">
                  {creating ? <><Loader2 className="h-4 w-4 animate-spin" /> Researching…</> : <><Sparkles className="h-4 w-4" /> Research & generate</>}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : guests.length === 0 ? (
          <div className="text-center py-20">
            <img src={wildDogLogo} alt="Wild Dog" className="h-24 mx-auto mb-2 drop-shadow-[0_0_24px_hsl(var(--primary)/0.4)]" />
            <h2 className="font-display text-2xl mb-1.5">No guests yet</h2>
            <p className="text-sm text-muted-foreground mb-5">Add your first guest and we'll research them in seconds.</p>
            <Button onClick={() => setOpen(true)} className="rounded-full shadow-glow"><Plus className="h-4 w-4" /> Add guest</Button>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {guests.map((g) => (
              <li key={g.id}>
                <div
                  onClick={() => navigate(`/guest/${g.id}`)}
                  className="group cursor-pointer bg-card border border-border/60 rounded-2xl p-4 shadow-card hover:border-primary/40 transition-colors flex items-center gap-3"
                >
                  <div className="h-11 w-11 rounded-xl bg-secondary flex items-center justify-center shrink-0">
                    <span className="font-display text-lg">{g.name.charAt(0).toUpperCase()}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{g.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {g.context || `${g.question_count} ${STYLES.find(s => s.value === g.question_style)?.label.toLowerCase()} questions`}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8"
                    onClick={(e) => { e.stopPropagation(); deleteGuest(g.id); }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      <footer className="max-w-2xl mx-auto px-4 pb-8 pt-4 text-center text-[11px] text-muted-foreground">
        © Gratitude. All rights reserved. · Licensed CC BY-NC 4.0 · Wild Dog by Sridhar Japamala
      </footer>
    </div>
  );
}
