// Compiled only into the disposable integration-test app; never shipped.
- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
    NSString *script=[NSString stringWithContentsOfURL:[NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"mac-ui.js"] encoding:NSUTF8StringEncoding error:nil];
    if(!script){fprintf(stderr,"Missing UI test\n");exit(1);}
    [webView callAsyncJavaScript:script arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id value,NSError *error){
        if(error){fprintf(stderr,"%s\n",error.description.UTF8String);exit(1);}NSLog(@"SMOKE: %@",value);
        NSString *out=NSProcessInfo.processInfo.environment[@"AURUM_SMOKE_DIR"];
        [self.web takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *image,NSError *captureError){
            if(image&&out){NSBitmapImageRep *rep=[NSBitmapImageRep imageRepWithData:image.TIFFRepresentation];[[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}]writeToFile:[out stringByAppendingPathComponent:@"intraday.png"] atomically:YES];}
            [self.web evaluateJavaScript:@"document.getElementById('back').click()" completionHandler:^(id unused,NSError *e){dispatch_after(dispatch_time(DISPATCH_TIME_NOW,300*NSEC_PER_MSEC),dispatch_get_main_queue(),^{[self.web takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *q,NSError *qe){if(!q || qe || !out){fprintf(stderr,"Missing compact snapshot\n");exit(1);}if(q&&out){NSBitmapImageRep *rep=[NSBitmapImageRep imageRepWithData:q.TIFFRepresentation];if(!rep.hasAlpha || [rep colorAtX:0 y:0].alphaComponent>.01 || self.panel.opaque || self.panel.hasShadow){fprintf(stderr,"Compact window is opaque\n");exit(1);}[[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}]writeToFile:[out stringByAppendingPathComponent:@"quote.png"] atomically:YES];}exit(0);}];});}];
        }];
    }];
}
