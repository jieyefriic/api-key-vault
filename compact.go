package main

import (
	rt "github.com/wailsapp/wails/v2/pkg/runtime"
)

func (a *App) Compact(on bool) {
	ctx := a.ctx
	if rt.WindowIsMaximised(ctx) {
		rt.WindowUnmaximise(ctx)
	}
	if on {
		rt.WindowSetMinSize(ctx, 560, 500)
		rt.WindowSetSize(ctx, 560, 650)
		anchor()
	} else {
		rt.WindowSetMinSize(ctx, 930, 610)
		rt.WindowSetSize(ctx, 1140, 738)
		rt.WindowCenter(ctx)
	}
	rt.EventsEmit(ctx, "layout", on)
}
