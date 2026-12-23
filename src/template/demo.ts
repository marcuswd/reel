// Props de exemplo para a composição "Video" quando ainda não há job construído.
// Marca neutra embutida: o motor não depende de nenhuma marca de cliente.
import { brandSchema, jobSchema, type VideoProps } from "../core/schema";

const brand = {
  slug: "padrao",
  name: "Padrão",
  colors: {
    bg: "#0f1115", bg2: "#1b2030", surface: "#1f2430", text: "#f5f6f8", textOnSurface: "#f5f6f8",
    muted: "#9aa3b2", primary: "#3b82f6", accent: "#22d3ee", highlight: "#facc15", palette: ["#3b82f6", "#22d3ee", "#facc15"],
  },
  fonts: { heading: { family: "Inter", outlines: "fonts/Inter-800.woff" }, body: { family: "Inter" } },
};

export const DEMO: VideoProps = {
  brand: brandSchema.parse(brand),
  langCode: "pt-BR",
  format: "16:9",
  voice: {},
  clipCaptions: {},
  musicSrc: null,
  job: jobSchema.parse({
    slug: "demo",
    brand: "padrao",
    music: { mode: "none" },
    scenes: [
      { id: "capa", type: "cover", eyebrow: "Gerador de vídeo", title: "Vídeo como [código]", subtitle: "Roteiro em JSON, marca em JSON, render em um comando" },
      { id: "lista", type: "list", title: "O que vem [pronto]", items: ["Câmera virtual", "Transições da marca", "Trilha sincronizada", "Legendas e idiomas"] },
      { id: "numeros", type: "stats", items: [{ value: 11, label: "tipos de cena" }, { value: 15, label: "transições" }, { value: 4, label: "formatos" }] },
      { id: "fim", type: "cta", title: "Bora [renderizar]", button: "pnpm video render" },
    ],
  }),
};
