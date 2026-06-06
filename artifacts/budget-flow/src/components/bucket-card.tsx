import { Link } from "wouter";
import { formatCurrency, getCategoryIcon } from "@/lib/utils";
import type { Bucket } from "@workspace/api-client-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface BucketCardProps {
  bucket: Bucket;
}

export function BucketCard({ bucket }: BucketCardProps) {
  const { name, category, plannedAmount, actualAmount, remaining, isOverspent } = bucket;
  
  const percentage = plannedAmount > 0 
    ? Math.min(100, Math.round((actualAmount / plannedAmount) * 100)) 
    : (actualAmount > 0 ? 100 : 0);
    
  const isWarning = percentage >= 80 && !isOverspent;

  return (
    <Link 
      href={`/buckets/${bucket.id}`}
      className="block group"
    >
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:border-slate-200 transition-all duration-300 h-full flex flex-col relative overflow-hidden">
        
        {/* Subtle decorative background gradient */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-slate-50 to-transparent opacity-50 rounded-bl-full pointer-events-none" />

        <div className="flex justify-between items-start mb-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-xl border border-slate-100">
              {getCategoryIcon(category)}
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 group-hover:text-primary transition-colors">{name}</h3>
              <p className="text-xs text-slate-500 capitalize">{category.replace('_', ' ')}</p>
            </div>
          </div>
        </div>

        <div className="mt-auto relative z-10">
          <div className="flex justify-between items-end mb-2">
            <div>
              <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-0.5">Spent</p>
              <p className="font-bold text-slate-900">{formatCurrency(actualAmount)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-0.5">Planned</p>
              <p className="font-semibold text-slate-500">{formatCurrency(plannedAmount)}</p>
            </div>
          </div>

          <Progress 
            value={percentage} 
            className="h-2 mb-3 bg-slate-100"
            indicatorClassName={cn(
              isOverspent ? "bg-red-500" : isWarning ? "bg-amber-500" : "bg-emerald-500"
            )}
          />

          <div className="flex items-center justify-between text-xs font-medium">
            {isOverspent ? (
              <span className="text-red-600 bg-red-50 px-2 py-1 rounded-md">
                Over by {formatCurrency(Math.abs(remaining))}
              </span>
            ) : (
              <span className="text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">
                {formatCurrency(remaining)} left
              </span>
            )}
            <span className="text-slate-400">{percentage}%</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
