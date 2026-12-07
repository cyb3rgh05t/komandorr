export default function PageHeader({ icon: Icon, title, subtitle, actions }) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {Icon && (
            <Icon className="w-6 h-6 sm:w-7 sm:h-7 text-theme-primary shrink-0" />
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold uppercase tracking-wider text-theme-text leading-tight truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="ops-label normal-case tracking-normal truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {actions && (
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            {actions}
          </div>
        )}
      </div>
      <div className="ops-divider" />
    </div>
  );
}
