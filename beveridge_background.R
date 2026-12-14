# Recreate the supplied dot artwork, without inventing economic observations.
# Run: Rscript beveridge_background.R

required_packages <- c("png", "ragg")
for (package in required_packages) {
  if (!requireNamespace(package, quietly = TRUE)) {
    stop("Install the required R package: ", package, call. = FALSE)
  }
}

script_argument <- grep("^--file=", commandArgs(), value = TRUE)
output_directory <- if (length(script_argument)) {
  dirname(normalizePath(sub("^--file=", "", script_argument[[1]])))
} else {
  getwd()
}

reference_path <- file.path(output_directory, "beveridge_reference.png")
output_path <- file.path(output_directory, "beveridge_background.png")
reference <- png::readPNG(reference_path)
stopifnot(identical(dim(reference)[1:2], c(600L, 518L)))

background <- "#14213D"
dot_color <- "#B0E0E6"
background_rgb <- as.numeric(grDevices::col2rgb(background)) / 255
dot_rgb <- as.numeric(grDevices::col2rgb(dot_color)) / 255
color_difference <- dot_rgb - background_rgb

rows <- 240:518
columns <- 75:435
artwork <- reference[rows, columns, 1:3]

# Recover antialiasing as opacity against the original navy background.
alpha <- matrix(0, nrow = length(rows), ncol = length(columns))
for (channel in 1:3) {
  alpha <- alpha + (artwork[, , channel] - background_rgb[channel]) *
    color_difference[channel]
}
alpha <- pmin(1, pmax(0, alpha / sum(color_difference^2)))

color_error <- matrix(0, nrow = length(rows), ncol = length(columns))
for (channel in 1:3) {
  expected <- background_rgb[channel] + alpha * color_difference[channel]
  color_error <- color_error + (artwork[, , channel] - expected)^2
}

# Keep the curve inside the hexagon, excluding its border and the title.
x <- matrix(rep(columns, each = length(rows)), nrow = length(rows))
y <- matrix(rep(rows, times = length(columns)), nrow = length(rows))
interior_bottom <- 442 + pmin(x - 10, 496 - x) * tan(pi / 6) - 14
alpha[y >= interior_bottom | color_error > 0.02] <- 0
stopifnot(sum(alpha > 0.5) > 4000)

dots <- array(0, dim = c(length(rows), length(columns), 4))
for (channel in 1:3) dots[, , channel] <- dot_rgb[channel]
dots[, , 4] <- alpha

# Portrait iPhone aspect ratio; quiet upper space for profile and links.
canvas_width <- 1290L
canvas_height <- 2796L
artwork_width <- 1070
artwork_height <- artwork_width * length(rows) / length(columns)
left <- (canvas_width - artwork_width) / 2
bottom <- 180

ragg::agg_png(
  output_path,
  width = canvas_width,
  height = canvas_height,
  units = "px",
  res = 144,
  background = background
)
tryCatch({
  graphics::par(mar = rep(0, 4), xaxs = "i", yaxs = "i")
  graphics::plot.new()
  graphics::plot.window(
    xlim = c(0, canvas_width), ylim = c(0, canvas_height), asp = 1
  )
  graphics::rasterImage(
    as.raster(dots),
    xleft = left, ybottom = bottom,
    xright = left + artwork_width, ytop = bottom + artwork_height,
    interpolate = TRUE
  )
}, finally = grDevices::dev.off())

message("Created ", output_path, " (", canvas_width, " x ", canvas_height, ")")
