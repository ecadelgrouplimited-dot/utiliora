"use client";

import { ToolIcon } from "@/components/icons/ToolIcon";
import { ToolCard } from "@/components/ToolCard";
import { ToolSearch } from "@/components/ToolSearch";
import { WorkflowBundleCard } from "@/components/WorkflowBundleCard";
import { useLocale } from "@/components/LocaleProvider";
import type { ResolvedWorkflowBundle } from "@/lib/growth";
import { getToolsByCategory } from "@/lib/tools";
import type { ToolCategory, ToolDefinition } from "@/lib/types";

interface HomePageContentProps {
  categories: ToolCategory[];
  allTools: ToolDefinition[];
  featuredTools: ToolDefinition[];
  heroTools: ToolDefinition[];
  workflowBundles: ResolvedWorkflowBundle[];
  latestTools: ToolDefinition[];
}

export function HomePageContent({
  categories,
  allTools,
  featuredTools,
  heroTools,
  workflowBundles,
  latestTools,
}: HomePageContentProps) {
  const { t } = useLocale();

  const title = t("home.title", undefined, "Simple tools. Instant results.");
  const splitAt = title.indexOf(". ");
  const titleLead = splitAt > 0 ? title.slice(0, splitAt + 1) : title;
  const titleTail = splitAt > 0 ? title.slice(splitAt + 2) : "";
  const orbitTools = heroTools.slice(0, 9);

  return (
    <div className="site-container page-stack u-home">
      <section className="hero u-hero">
        <div className="u-hero-glow" aria-hidden="true" />
        <div className="u-hero-copy">
          <p className="u-hero-pill">
            <span className="u-pulse" aria-hidden="true" />
            {`${allTools.length}+ free tools`} · no signup · runs in your browser
          </p>
          <h1>
            {titleLead}
            {titleTail ? (
              <>
                {" "}
                <span className="u-grad-text">{titleTail}</span>
              </>
            ) : null}
          </h1>
          <p className="u-hero-lede">
            {t(
              "home.description",
              undefined,
              "Fast browser-based tools for SEO, creators, developers, business ops, and everyday calculations. No forced signup. No clutter. Just fast outcomes.",
            )}
          </p>
          <div className="hero-cta u-hero-cta">
            <a className="u-btn u-btn-primary" href="/tools">
              {t("home.cta_explore", undefined, "Explore all tools")}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
            <a className="u-btn u-btn-ghost" href="/start-here">
              {t("home.cta_start_here", undefined, "Start here")}
            </a>
            <a className="u-btn u-btn-ghost" href="/workflows">
              {t("home.cta_workflows", undefined, "Browse workflow bundles")}
            </a>
          </div>
          <dl className="u-stats">
            <div>
              <dt>{allTools.length}+</dt>
              <dd>{t("home.tools_live_suffix", undefined, "tools live and growing weekly.")}</dd>
            </div>
            <div>
              <dt>{workflowBundles.length}</dt>
              <dd>workflow bundles</dd>
            </div>
            <div>
              <dt>0</dt>
              <dd>signups required</dd>
            </div>
          </dl>
        </div>
        <div className="u-hero-orbit" aria-label="Popular tools">
          {orbitTools.map((tool, index) => (
            <a
              key={`orbit-${tool.slug}`}
              href={`/${tool.category}/${tool.slug}`}
              className="u-orbit-tile"
              style={{ animationDelay: `${(index % 5) * -1.3}s` }}
              title={tool.title}
            >
              <ToolIcon slug={tool.slug} category={tool.category} size={58} />
              <span>{tool.title.replace(/ (Calculator|Generator|Converter|Tool)$/i, "")}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="u-cat-rail" aria-label={t("home.categories_aria", undefined, "Tool categories")}>
        {categories.map((category) => {
          const count = getToolsByCategory(category.slug).length;
          return (
            <a key={`rail-${category.slug}`} href={`/${category.slug}`} className={`u-cat-pill cat-${category.slug}`}>
              <ToolIcon category={category.slug} size={36} />
              <span>
                <strong>{t(`category.${category.slug}.title`, undefined, category.title)}</strong>
                <small>{t("home.tools_available", { count }, `${count} tools available`)}</small>
              </span>
            </a>
          );
        })}
      </section>

      <ToolSearch tools={allTools} />

      <section className="content-block info-card u-band">
        <div className="section-head">
          <h2>{t("home.featured_workflows", undefined, "Start with ready-made workflows")}</h2>
          <a href="/workflows">{t("home.view_all_workflows", undefined, "View all workflows")}</a>
        </div>
        <p>
          {t(
            "home.featured_workflows_desc",
            undefined,
            "Choose a guided workflow when you want to finish a complete task faster. Each one groups the right tools for a clear outcome.",
          )}
        </p>
        <div className="workflow-grid">
          {workflowBundles.slice(0, 4).map((bundle) => (
            <WorkflowBundleCard key={bundle.slug} bundle={bundle} />
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>{t("home.hero_tools", undefined, "Featured hero tools")}</h2>
          <a href="/start-here">{t("home.view_best_tools", undefined, "See recommended tools")}</a>
        </div>
        <div className="tool-grid">
          {featuredTools.map((tool) => (
            <ToolCard key={`${tool.category}-${tool.slug}`} tool={tool} />
          ))}
        </div>
      </section>

      <section className="category-overview" aria-label={t("home.categories_aria", undefined, "Tool categories")}>
        {categories.map((category) => {
          const count = getToolsByCategory(category.slug).length;
          const title = t(`category.${category.slug}.title`, undefined, category.title);
          const description = t(`category.${category.slug}.description`, undefined, category.description);

          return (
            <article key={category.slug} className={`category-card u-card cat-${category.slug}`}>
              <ToolIcon category={category.slug} size={48} />
              <h2>
                <a href={`/${category.slug}`} className="u-card-link">{title}</a>
              </h2>
              <p>{description}</p>
              <small>{t("home.tools_available", { count }, `${count} tools available`)}</small>
            </article>
          );
        })}
      </section>

      <section className="content-block info-card">
        <div className="section-head">
          <h2>Popular instant unit converters</h2>
          <a href="/converters">See all converters</a>
        </div>
        <p>One-click unit conversions with exact formulas and reference tables.</p>
        <div className="chip-row">
          <a className="chip-link" href="/converters/cm-to-feet">cm to feet</a>
          <a className="chip-link" href="/converters/feet-to-cm">feet to cm</a>
          <a className="chip-link" href="/converters/kg-to-lbs">kg to lbs</a>
          <a className="chip-link" href="/converters/lbs-to-kg">lbs to kg</a>
          <a className="chip-link" href="/converters/celsius-to-fahrenheit">°C to °F</a>
          <a className="chip-link" href="/converters/fahrenheit-to-celsius">°F to °C</a>
          <a className="chip-link" href="/converters/acres-to-hectares">acres to hectares</a>
          <a className="chip-link" href="/converters/km-to-miles">km to miles</a>
          <a className="chip-link" href="/converters/inches-to-cm">inches to cm</a>
          <a className="chip-link" href="/converters/liters-to-gallons">liters to gallons</a>
          <a className="chip-link" href="/converters/gb-to-mb">GB to MB</a>
          <a className="chip-link" href="/converters/bar-to-psi">bar to psi</a>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>{t("home.popular", undefined, "Recently added tools")}</h2>
          <a href="/tools">{t("home.view_full_directory", undefined, "View full directory")}</a>
        </div>
        <div className="tool-grid">
          {latestTools.map((tool) => (
            <ToolCard key={`${tool.category}-${tool.slug}`} tool={tool} />
          ))}
        </div>
      </section>

      <section className="content-block info-card">
        <h2>{t("home.why_utiliora", undefined, "Find the fastest way to get the job done")}</h2>
        <p>
          {t(
            "home.why_utiliora_desc",
            undefined,
            "Start with a recommended tool or workflow if you already know the job you want to finish. You can still browse the full directory any time.",
          )}
        </p>
        <div className="chip-row">
          <a className="chip-link" href="/seo-tools/meta-tag-generator">SEO launch tasks</a>
          <a className="chip-link" href="/image-tools/background-remover">Creator asset tasks</a>
          <a className="chip-link" href="/productivity-tools/bank-statement-normalizer-expense-intelligence">Money clarity tasks</a>
          <a className="chip-link" href="/productivity-tools/job-application-kit-builder">Career prep tasks</a>
        </div>
      </section>

      <section className="content-block info-card">
        <h2>{t("home.company_support_title", undefined, "Company and support")}</h2>
        <p>
          {t(
            "home.company_support_desc",
            undefined,
            "Learn how Utiliora works, contact our team, and review platform policies.",
          )}
        </p>
        <div className="button-row">
          <a className="action-button secondary" href="/about">
            {t("nav.about", undefined, "About")}
          </a>
          <a className="action-button secondary" href="/contact">
            {t("nav.contact", undefined, "Contact")}
          </a>
          <a className="action-button secondary" href="/privacy">
            {t("footer.privacy", undefined, "Privacy")}
          </a>
          <a className="action-button secondary" href="/terms">
            {t("footer.terms", undefined, "Terms")}
          </a>
        </div>
      </section>
    </div>
  );
}
