"use client";
import Image from "next/image";
import { FiCamera } from "react-icons/fi";
import photos from "@/data/photography.json";
import { PageBackdrop, PageHeader, GlowCard } from "@/components/classic/PageShell";


export default function Photography() {
  return (
    <section className="relative mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <PageBackdrop />

      <PageHeader eyebrow="Gallery" title="My" accent="Photography" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        {photos.map((photo, i) => (
          <GlowCard key={photo.id} delay={i * 0.08} className="aspect-square">
            <span
              aria-hidden
              className="absolute inset-0 bg-gradient-to-br from-sky-600/25 via-transparent to-cyan-500/25"
            />
            <span
              aria-hidden
              className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(14, 165, 233,0.18),transparent_65%)]"
            />
            {photo.image && (
              <Image src={photo.image} alt={photo.caption || "Photo"} fill sizes="(min-width: 768px) 33vw, 50vw" className="object-cover transition duration-700 group-hover:scale-105" />
            )}
            <span aria-hidden className="carousel-sheen pointer-events-none absolute inset-0" />
            <span className="absolute inset-0 flex items-center justify-center">
              <FiCamera
                aria-hidden
                className="text-3xl text-white/15 transition-all duration-500 group-hover:scale-110 group-hover:-rotate-6 group-hover:text-white/30 sm:text-4xl"
              />
            </span>
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#020817] to-transparent"
            />
            {photo.caption && (
              <span className="absolute inset-x-0 bottom-0 z-10 p-3 text-sm font-medium text-white">{photo.caption}</span>
            )}
          </GlowCard>
        ))}
      </div>

    </section>
  );
}
