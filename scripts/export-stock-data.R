# Reproduce stock curve and annotation point estimates from SCF R/22.
# Full family population, not the age-restricted family-size sample.
suppressPackageStartupMessages({library(data.table);library(jsonlite)})
args <- commandArgs(trailingOnly=TRUE)
scf <- if(length(args)) normalizePath(args[1]) else normalizePath('../blogs_2026_10_three_kids_SCF')
source(file.path(scf,'R/scf_functions.R'))
x25 <- readRDS(file.path(scf,'data/scf_linked.rds'))[year==2025,.(NETWORTH,EQUITY,WGT)]
stopifnot(all(is.finite(x25$NETWORTH)),all(is.finite(x25$EQUITY)),all(x25$EQUITY>=0),all(x25$WGT>0))
# rep_stat's baseline is the same pooled-implicate statistic. No new SEs are needed.
shares <- 100*top_shares(x25$NETWORTH,x25$EQUITY,x25$WGT,c(0,.5,.9,.99,1))
nums <- fread(file.path(scf,'graphics/post_numbers.csv'))
expected <- nums[match(paste('equity_share Ranked by wealth',c('Bottom 50%','50th-90th','90th-99th','Top 1%')),item),value]
stopifnot(max(abs(shares-expected))<1e-8,abs(sum(shares)-100)<1e-8)
# Exact R/22 curve: sort by net worth, pool implicates with WGT, round x to
# tenths of a percentile and keep the maximum cumulative share within each x.
cx <- x25[order(NETWORTH)][,.(x=100*cumsum(WGT)/sum(WGT),y=100*cumsum(EQUITY*WGT)/sum(EQUITY*WGT))]
cx <- rbind(data.table(x=0,y=0),cx[,.(y=max(y)),by=.(x=round(x,1))])
stopifnot(all(diff(cx$x)>=0),all(diff(cx$y)>=-1e-10),abs(tail(cx$y,1)-100)<1e-8)
meta <- list(source='Federal Reserve Survey of Consumer Finances; Mike Konczal calculations',year=2025,
 population='All SCF economic families; no age restriction',ranking='Net worth, not income or stock holdings',
 measure='Cumulative share of total EQUITY; directly and indirectly held stock, including funds and retirement accounts',
 weighting='Pooled implicates with WGT, already divided by five; no second division',
 curve='R/22: net-worth sort, cumulative weighted totals, x rounded to 0.1 and max y per rounded x',
 source_head=system2('git',c('-C',shQuote(scf),'rev-parse','HEAD'),stdout=TRUE),
 source_md5=as.list(setNames(unname(tools::md5sum(file.path(scf,c('data/scf_linked.rds','R/22_post_kids_graphics.R','R/scf_functions.R','graphics/post_numbers.csv')))),c('data/scf_linked.rds','R/22_post_kids_graphics.R','R/scf_functions.R','graphics/post_numbers.csv'))))
result <- list(metadata=meta,bottom50=shares[1],bottom90=sum(shares[1:2]),top10=sum(shares[3:4]),curve=cx)
write_json(result,'src/kids/stock-data.json',auto_unbox=TRUE,pretty=TRUE,digits=NA)
fwrite(cx,'out/third-kid-graphics/stock-ownership-curve-data.csv')
write_json(meta,'out/third-kid-graphics/stock-data-provenance.json',auto_unbox=TRUE,pretty=TRUE)
cat(sprintf('Validated all four wealth-group shares. Bottom 50%%: %.8f%%; top 10%%: %.8f%%. Exported %d aggregate curve points.\n',shares[1],sum(shares[3:4]),nrow(cx)))
