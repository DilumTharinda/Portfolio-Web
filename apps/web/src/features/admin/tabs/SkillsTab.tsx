import { useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

export function SkillsTab({
  skills,
  refetchSkills,
}: {
  skills: RouterOutputs["portfolio"]["getSkills"];
  refetchSkills: () => unknown;
}) {
  // Skills form state
  const [skillId, setSkillId] = useState<number | undefined>();
  const [skillName, setSkillName] = useState("");
  const [skillLevel, setSkillLevel] = useState("Expert");
  const [skillDescription, setSkillDescription] = useState("");
  const [skillCategory, setSkillCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");

  const resetSkillForm = () => {
    setSkillId(undefined);
    setSkillName("");
    setSkillLevel("Expert");
    setSkillDescription("");
    setSkillCategory("DevOps");
  };

  const upsertSkill = trpc.portfolio.upsertSkill.useMutation({
    onSuccess: () => {
      toast.success("Skill saved successfully");
      refetchSkills();
      resetSkillForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteSkill = trpc.portfolio.deleteSkill.useMutation({
    onSuccess: () => {
      toast.success("Skill deleted");
      refetchSkills();
    },
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-1 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{skillId ? "Edit Skill" : "Add New Skill"}</CardTitle>
            <CardDescription>Add technical competencies to your Interactive Skill Matrix.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => {
              e.preventDefault();
              upsertSkill.mutate({
                id: skillId,
                name: skillName,
                level: skillLevel,
                description: skillDescription,
                category: skillCategory as any,
              });
            }} className="space-y-4">

              <div className="space-y-2">
                <Label>Skill Name</Label>
                <Input value={skillName} onChange={e => setSkillName(e.target.value)} required placeholder="e.g. Kubernetes & EKS" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Proficiency Level</Label>
                  <Input value={skillLevel} onChange={e => setSkillLevel(e.target.value)} required placeholder="e.g. Expert" />
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select value={skillCategory} onValueChange={(val: any) => setSkillCategory(val)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DevOps">Cloud & DevOps</SelectItem>
                      <SelectItem value="IoT">IoT & Embedded</SelectItem>
                      <SelectItem value="Full Stack">Full Stack</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Short Description</Label>
                <Textarea 
                  value={skillDescription} 
                  onChange={e => setSkillDescription(e.target.value)} 
                  required 
                  rows={2}
                  placeholder="e.g. Multi-cluster service mesh, custom controllers..."
                />
              </div>

              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={upsertSkill.isPending} className="flex-1">
                  {skillId ? "Update Skill" : "Create Skill"}
                </Button>
                {skillId && (
                  <Button type="button" variant="outline" onClick={resetSkillForm}>Cancel</Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-2 space-y-4">
        <h3 className="font-serif font-bold text-xl mb-4">Existing Skills</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {skills.map((s: any) => (
            <div key={s.id} className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono px-2 py-1 bg-secondary rounded-full">{s.category}</span>
                  <span className="text-xs font-mono text-muted-foreground">{s.level}</span>
                </div>
                <h4 className="font-bold">{s.name}</h4>
                <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
              </div>
              <div className="flex gap-2 mt-4 pt-4 border-t border-border">
                <Button variant="outline" size="sm" className="flex-1 text-xs h-8" onClick={() => {
                  setSkillId(s.id);
                  setSkillName(s.name);
                  setSkillLevel(s.level);
                  setSkillDescription(s.description);
                  setSkillCategory(s.category as any);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}>Edit</Button>
                <Button variant="destructive" size="sm" className="h-8" onClick={() => {
                  if (confirm("Delete this skill?")) deleteSkill.mutate({ id: s.id });
                }}>
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            </div>
          ))}
          {skills.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground border border-dashed border-border rounded-xl">
              No skills found. Add your first skill using the form.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
