import { useState } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Cloud } from "lucide-react";
import type { RouterOutputs } from "@/lib/trpc";

export function SkillsSection({ skills }: { skills: RouterOutputs["portfolio"]["getSkills"] }) {
  const [skillTab, setSkillTab] = useState<"devops" | "iot" | "fullstack">("devops");

  return (
    <motion.section 
      id="skills" 
      className="py-20 border-t border-border"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-12">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Technical Competencies</span>
          <h2 className="text-3xl md:text-4xl font-serif font-bold">Interactive Skill Matrix</h2>
          <p className="text-muted-foreground">
            Explore my technical depth across DevOps, IoT, and Full Stack domains.
          </p>
        </div>

        {/* Skill Matrix Tabs */}
        <div className="flex justify-center mb-10">
          <div className="inline-flex p-1 rounded-lg border border-border bg-card">
            <button 
              onClick={() => setSkillTab("devops")}
              className={`px-6 py-2.5 rounded-md font-medium text-sm transition-all ${
                skillTab === "devops" 
                  ? "bg-primary text-primary-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Cloud & DevOps
            </button>
            <button 
              onClick={() => setSkillTab("iot")}
              className={`px-6 py-2.5 rounded-md font-medium text-sm transition-all ${
                skillTab === "iot" 
                  ? "bg-primary text-primary-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              IoT & Embedded
            </button>
            <button 
              onClick={() => setSkillTab("fullstack")}
              className={`px-6 py-2.5 rounded-md font-medium text-sm transition-all ${
                skillTab === "fullstack" 
                  ? "bg-primary text-primary-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Full Stack & Backend
            </button>
          </div>
        </div>

        {/* Skill Tab Content */}
        <div className="max-w-4xl mx-auto">
          {skillTab === "devops" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 animate-in fade-in duration-300">
              {skills.filter((s: any) => s.category === "DevOps").map((skill: any, i: number) => (
                <div key={i} className="p-5 rounded-xl border border-border bg-card space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-base">{skill.name}</h4>
                    <Badge variant="outline" className="font-mono text-xs">{skill.level}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{skill.description}</p>
                </div>
              ))}
            </div>
          )}

          {skillTab === "iot" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 animate-in fade-in duration-300">
              {skills.filter((s: any) => s.category === "IoT").map((skill: any, i: number) => (
                <div key={i} className="p-5 rounded-xl border border-border bg-card space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-base">{skill.name}</h4>
                    <Badge variant="outline" className="font-mono text-xs">{skill.level}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{skill.description}</p>
                </div>
              ))}
            </div>
          )}

          {skillTab === "fullstack" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 animate-in fade-in duration-300">
              {skills.filter((s: any) => s.category === "Full Stack").map((skill: any, i: number) => (
                <div key={i} className="p-5 rounded-xl border border-border bg-card space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-base">{skill.name}</h4>
                    <Badge variant="outline" className="font-mono text-xs">{skill.level}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{skill.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
