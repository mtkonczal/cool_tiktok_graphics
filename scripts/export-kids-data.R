# Export chart aggregates from the current SCF production outputs.
# No source data or empirical specification is changed; reproduce R/22 exactly.
suppressPackageStartupMessages({library(data.table);library(jsonlite)})
args <- commandArgs(trailingOnly = TRUE)
scf <- if (length(args)) normalizePath(args[1]) else normalizePath('../blogs_2026_10_three_kids_SCF')
main <- readRDS(file.path(scf, 'output/kids_main.rds'))
ci <- readRDS(file.path(scf, 'output/kids_bin_ci.rds'))
changes <- readRDS(file.path(scf, 'output/kids_period_change.rds'))
nums <- fread(file.path(scf, 'graphics/post_numbers.csv'))
shared <- fread(file.path(scf, 'graphics/first_chart_data.csv'))
stopifnot(all(main$AGE >= 45 & main$AGE <= 64))
stopifnot(setequal(unique(main[period == '2013-2025', year]), c(2013,2016,2019,2022,2025)))
bins <- levels(main$inc_bin)
# Same weighted pooled point estimates as the historical chart in R/22.
# These are repeated cross-sections, with equal total weight per wave.
history <- main[period %in% c('1989-1998','2013-2025'),
 .(value=sum(100*(kids >= 3)*w)/sum(w)), by=.(period,inc_bin)]
recent <- ci[rank == 'inc_rank' & outcome == 'share3'][order(inc_bin)]
stopifnot(nrow(recent)==12, nrow(history)==24)
for (i in seq_along(bins)) {
 b <- bins[i]
 for (pp in c('1989-1998','2013-2025')) {
  expected <- nums[item == paste('share3p',pp,b), value]
  stopifnot(length(expected)==1, abs(history[period==pp & inc_bin==b,value]-expected)<1e-8)
 }
 stopifnot(abs(recent$est[i]-shared$share_three_plus_children_percent[i])<=.00501)
 # Do not harmonize estimators: R/22's first chart averages implicate ratios;
 # its historical chart pools rows. Tiny subgroup-ratio differences are real.
}
wave_weights <- main[period %in% c('1989-1998','2013-2025'),.(total=sum(w)),by=.(period,year)]
stopifnot(all(wave_weights[,.(spread=max(total)-min(total)),by=period]$spread<1e-10))
rows <- lapply(seq_along(bins),function(i) list(
 bin=bins[i], label=if (i==12) 'Top 1%' else sub('P','',bins[i],fixed=TRUE),
 recent=recent$est[i], se=recent$se[i], lower=recent$est[i]-1.96*recent$se[i],
 upper=recent$est[i]+1.96*recent$se[i],
 early=history[period=='1989-1998' & inc_bin==bins[i],value],
 historicalRecent=history[period=='2013-2025' & inc_bin==bins[i],value]))
files <- c('blog_post_text.md','R/22_post_kids_graphics.R','output/kids_main.rds',
 'output/kids_bin_ci.rds','output/kids_period_change.rds','graphics/post_numbers.csv','graphics/first_chart_data.csv')
meta <- list(source='Federal Reserve Survey of Consumer Finances; Mike Konczal calculations',
 source_repository=scf, source_head=system2('git',c('-C',shQuote(scf),'rev-parse','HEAD'),stdout=TRUE),
 source_md5=as.list(setNames(unname(tools::md5sum(file.path(scf,files))),files)),
 population='Economic families; reference person aged 45-64',
 outcome='KIDS + max(X5910, 0), >= 3; an imperfect family child count, not births',
 ranking='Usual family income within year, implicate and 5-year age band; 1989/1992 use actual income',
 recent_waves=c(2013,2016,2019,2022,2025), early_waves=c(1989,1992,1995,1998),
 weighting='Equal total weight per wave; first chart: implicate-averaged ratios; history: pooled ratios, matching R/22 exactly',
 intervals='Pointwise 95% normal intervals: Fed replicate weights plus multiple-imputation variance; recent chart only',
 x_spacing='12 equally spaced ordered categories; bins cover unequal percentile ranges',
 data_checked_against='Current post_numbers.csv, first_chart_data.csv and production RDS files')
result <- list(metadata=meta,bins=rows,period_tests=as.data.frame(changes[changes$rank=='income (production)' & changes$period=='change',]))
write_json(result,'src/kids/data.json',auto_unbox=TRUE,pretty=TRUE,digits=NA)
fwrite(rbindlist(rows),'out/third-kid-graphics/chart-data.csv')
write_json(meta,'out/third-kid-graphics/data-provenance.json',auto_unbox=TRUE,pretty=TRUE)
cat('Validated 12 recent bins, 24 historical values, both period wave weights, and rounded sharing CSV.\n')
