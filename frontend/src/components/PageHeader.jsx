export default function PageHeader({ icon: Icon, title, subtitle, actions }) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {Icon && (
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl shrink-0 text-theme-primary bg-theme-primary/10 border border-theme-primary/20">
              <Icon className="w-5 h-5" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-theme-text leading-tight truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="glass-label truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && (
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
