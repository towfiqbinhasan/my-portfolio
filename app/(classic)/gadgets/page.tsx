"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import { FiCheck } from "react-icons/fi";
import { PageBackdrop, PageHeader, GlowCard } from "@/components/classic/PageShell";
import { Lightbox, lightboxItem } from "@/components/classic/Carousel";
import type { IconType } from "react-icons";
import { getIcon } from "@/lib/iconMap";
import gadgetsData from "@/data/gadgets.json";

type GadgetItem = {
  name: string;
  category: string;
  icon: IconType;
  image: string;
  specs: string[];
};

const gadgets: GadgetItem[] = gadgetsData.map((g) => ({ ...g, icon: getIcon(g.icon) }));

function GadgetCard({
  gadget,
  index,
  onClick,
}: {
  gadget: GadgetItem;
  index: number;
  onClick: () => void;
}) {
  const Icon = gadget.icon;
  return (
    <GlowCard delay={index * 0.08}>
      <button
        type="button"
        onClick={onClick}
        aria-label={gadget.name}
        className="btn-press block w-full cursor-pointer text-left"
      >
        <div className="relative h-44 w-full overflow-hidden bg-black/40 sm:h-48">
          <Image
            src={gadget.image}
            alt={gadget.name}
            fill
            sizes="(max-width: 640px) 100vw, 400px"
            className="object-contain p-4 transition-transform duration-700 ease-out group-hover:scale-110"
          />
          {/* Scrim so the chip stays readable over any product shot */}
          <span
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-[#020817] via-[#020817]/10 to-transparent"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-sky-200 ring-1 ring-white/10 backdrop-blur transition-all duration-500 group-hover:bg-sky-500/30 group-hover:text-white group-hover:ring-sky-400/50">
            <Icon className="text-sm transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6" /> {gadget.category}
          </span>
          <span aria-hidden className="carousel-sheen pointer-events-none absolute inset-0" />
        </div>

        <div className="relative p-5">
          <h3 className="text-base font-semibold leading-snug text-white">{gadget.name}</h3>
          <p className="mt-1.5 text-xs text-gray-500 transition-colors duration-300 group-hover:text-sky-300">
            Tap to view full specifications
          </p>
          <span
            aria-hidden
            className="mt-3 block h-px w-8 bg-gradient-to-r from-sky-400 to-cyan-400 transition-all duration-500 group-hover:w-16"
          />
        </div>
      </button>
    </GlowCard>
  );
}

function GadgetDetails({ gadget }: { gadget: GadgetItem }) {
  const Icon = gadget.icon;
  return (
    <>
      <motion.div
        {...lightboxItem(0)}
        className="relative h-56 w-full bg-[#020b1f] xs:h-64 sm:h-72 md:h-80"
      >
        <Image
          src={gadget.image}
          alt={gadget.name}
          fill
          sizes="(min-width: 1024px) 896px, 100vw"
          className="object-contain p-5 sm:p-8"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0a1730] to-transparent"
        />
      </motion.div>

      <div className="relative border-t border-white/5 p-5 sm:p-7 md:p-8">
        <motion.div {...lightboxItem(1)}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 text-[11px] uppercase tracking-wider text-sky-200">
            <Icon className="text-sm" /> {gadget.category}
          </span>
          <h3 className="mt-3 bg-gradient-to-r from-white via-sky-200 to-cyan-200 bg-clip-text text-2xl font-semibold leading-snug text-transparent sm:text-3xl">
            {gadget.name}
          </h3>
        </motion.div>

        {/* Two columns from sm up, so the longer spec lines stay short and scannable */}
        <div className="mt-6 grid gap-2.5 border-t border-white/5 pt-6 sm:grid-cols-2 sm:gap-3">
          {gadget.specs.map((spec, i) => (
            <motion.div
              key={spec}
              {...lightboxItem(2 + i)}
              className="group/spec flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3.5 transition duration-300 hover:-translate-y-0.5 hover:border-sky-400/30 hover:bg-white/[0.06]"
            >
              <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500/40 to-cyan-400/40 ring-1 ring-sky-400/30 transition duration-300 group-hover/spec:scale-110 group-hover/spec:ring-sky-400/60">
                <FiCheck className="text-[11px] text-sky-50" />
              </span>
              <p className="min-w-0 break-words text-sm leading-[1.8] text-gray-300">{spec}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </>
  );
}

export default function GadgetsPage() {
  const [selected, setSelected] = useState<GadgetItem | null>(null);

  return (
    <section className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <PageBackdrop />

      <PageHeader
        eyebrow="Everyday tech"
        title="My"
        accent="Gadgets"
        description="A look at the devices and tools I use daily for coding, gaming, content creation, and research work."
      />

      <div className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
        {gadgets.map((gadget, i) => (
          <GadgetCard
            key={gadget.name}
            gadget={gadget}
            index={i}
            onClick={() => setSelected(gadget)}
          />
        ))}
      </div>

      <Lightbox
        open={selected !== null}
        onClose={() => setSelected(null)}
        contentKey={selected?.name}
        wide
      >
        {selected && <GadgetDetails gadget={selected} />}
      </Lightbox>
    </section>
  );
}
