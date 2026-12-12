import Link from "next/link";

import {
  buildRequestsHref,
  requestTeams,
  type RequestFilters,
} from "@/lib/filters";

const statuses = ["open", "in_progress", "done"] as const;

function humanize(value: string): string {
  const words = value.replace("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * 筛选条：两行链接，点一下换一个维度，另一个维度原样保留。
 * 是链接而不是表单 —— 每个筛选结果都有自己的网址，可以直接分享。
 */
export function RequestFiltersBar({ filters }: { filters: RequestFilters }) {
  const teamOptions = [
    {
      value: "all",
      label: "All teams",
      href: buildRequestsHref({ status: filters.status }),
    },
    ...requestTeams.map((team) => ({
      value: team,
      label: humanize(team),
      href: buildRequestsHref({ team, status: filters.status }),
    })),
  ];

  const statusOptions = [
    {
      value: "all",
      label: "All status",
      href: buildRequestsHref({ team: filters.team }),
    },
    ...statuses.map((status) => ({
      value: status,
      label: humanize(status),
      href: buildRequestsHref({ team: filters.team, status }),
    })),
  ];

  return (
    <div className="mt-8 flex flex-col gap-2 text-sm">
      <FilterRow
        ariaLabel="Filter by team"
        options={teamOptions}
        active={filters.team ?? "all"}
      />
      <FilterRow
        ariaLabel="Filter by status"
        options={statusOptions}
        active={filters.status ?? "all"}
      />
    </div>
  );
}

function FilterRow({
  ariaLabel,
  options,
  active,
}: {
  ariaLabel: string;
  options: { value: string; label: string; href: string }[];
  active: string;
}) {
  return (
    <div aria-label={ariaLabel} className="flex flex-wrap items-center gap-1">
      {options.map((option) => {
        const isActive = option.value === active;
        return (
          <Link
            key={option.value}
            href={option.href}
            aria-current={isActive ? "true" : undefined}
            className={
              isActive
                ? "rounded-md bg-muted px-2.5 py-1 font-medium text-foreground"
                : "rounded-md px-2.5 py-1 text-muted-foreground hover:text-foreground"
            }
          >
            {option.label}
          </Link>
        );
      })}
    </div>
  );
}
