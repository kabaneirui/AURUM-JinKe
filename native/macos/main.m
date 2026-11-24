#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

@interface GoldPanel : NSPanel @end
@implementation GoldPanel
- (BOOL)canBecomeKeyWindow { return YES; }
- (BOOL)canBecomeMainWindow { return NO; }
@end

@interface Widget : NSObject <NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate>
@property(strong) GoldPanel *panel;
@property(strong) WKWebView *web;
@property(strong) NSStatusItem *item;
@property(strong) id monitor;
@property(strong) NSURL *index;
@property BOOL compact;
@property NSPoint quoteAnchor;
@end
@implementation Widget
- (void)position:(NSPoint)top size:(NSSize)size {
    NSScreen *screen=self.panel.screen ?: NSScreen.mainScreen;
    for (NSScreen *s in NSScreen.screens) if(NSPointInRect(NSMakePoint(top.x+8,top.y-8),s.frame)){screen=s;break;}
    NSRect r=screen.visibleFrame;
    [self.panel setFrame:NSMakeRect(MAX(NSMinX(r),MIN(top.x,NSMaxX(r)-size.width)),MAX(NSMinY(r),MIN(top.y-size.height,NSMaxY(r)-size.height)),size.width,size.height) display:YES];
}
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
    WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];[cfg.userContentController addScriptMessageHandler:self name:@"aurum"];
    self.web=[[WKWebView alloc] initWithFrame:NSZeroRect configuration:cfg];self.web.navigationDelegate=self;[self.web setValue:@NO forKey:@"drawsBackground"];
    self.compact=YES; NSSize size=NSMakeSize(222,56);
    self.panel=[[GoldPanel alloc] initWithContentRect:(NSRect){NSZeroPoint,size} styleMask:NSWindowStyleMaskBorderless|NSWindowStyleMaskNonactivatingPanel backing:NSBackingStoreBuffered defer:NO];
    self.panel.title=@"金刻 · 黄金悬浮窗";self.panel.releasedWhenClosed=NO;self.panel.hidesOnDeactivate=NO;self.panel.level=NSFloatingWindowLevel;self.panel.collectionBehavior=NSWindowCollectionBehaviorCanJoinAllSpaces|NSWindowCollectionBehaviorFullScreenAuxiliary;self.panel.opaque=NO;self.panel.backgroundColor=NSColor.clearColor;self.panel.hasShadow=NO;self.panel.contentView=self.web;
    NSUserDefaults *prefs=NSUserDefaults.standardUserDefaults;NSRect r=NSScreen.mainScreen.visibleFrame;
    NSPoint point=[prefs objectForKey:@"left"]?NSMakePoint([prefs doubleForKey:@"left"],[prefs doubleForKey:@"top"]):NSMakePoint(NSMaxX(r)-size.width-24,NSMaxY(r)-24);
    [self position:point size:size];
    self.monitor=[NSEvent addLocalMonitorForEventsMatchingMask:(NSEventMaskLeftMouseDown|NSEventMaskRightMouseDown) handler:^NSEvent *(NSEvent *event){
        if(event.window==self.panel && (event.type==NSEventTypeRightMouseDown || (event.modifierFlags&NSEventModifierFlagControl))){[self.web evaluateJavaScript:@"document.dispatchEvent(new Event('contextmenu',{cancelable:true}))" completionHandler:nil];return nil;}
        NSPoint p=event.locationInWindow;NSSize s=self.panel.frame.size;
        BOOL dragZone=self.compact ? p.x<50 : (p.y>s.height-46 && p.x<s.width-111);
        if(event.window==self.panel && !(event.modifierFlags&NSEventModifierFlagControl) && dragZone){[self.panel performWindowDragWithEvent:event];if(self.compact){[prefs setDouble:NSMinX(self.panel.frame) forKey:@"left"];[prefs setDouble:NSMaxY(self.panel.frame) forKey:@"top"];}return nil;}return event;
    }];
    self.item=[NSStatusBar.systemStatusBar statusItemWithLength:NSSquareStatusItemLength];self.item.button.image=[NSImage imageWithSystemSymbolName:@"chart.bar.fill" accessibilityDescription:@"金刻黄金报价"];self.item.button.toolTip=@"金刻 · 黄金报价";
    NSMenu *menu=[NSMenu new];[menu addItemWithTitle:@"显示悬浮窗" action:@selector(front:) keyEquivalent:@""].target=self;[menu addItem:NSMenuItem.separatorItem];[menu addItemWithTitle:@"退出金刻" action:@selector(terminate:) keyEquivalent:@"q"];self.item.menu=menu;
    NSURL *root=[NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"web" isDirectory:YES];self.index=[root URLByAppendingPathComponent:@"index.html"];
    [self.web loadFileURL:self.index allowingReadAccessToURL:root];[self.panel orderFrontRegardless];
}
- (void)front:(id)sender { [self.panel orderFrontRegardless]; }
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if(!message.frameInfo.isMainFrame || ![message.body isKindOfClass:NSDictionary.class])return;
    NSDictionary *data=message.body;NSString *type=data[@"type"];
    if([type isEqual:@"view"]){
        NSString *v=data[@"view"];BOOL nextCompact=[v isEqual:@"quote"];NSSize size;
        if(nextCompact)size=NSMakeSize(222,56);else if([v isEqual:@"chart"])size=NSMakeSize(390,445);else if([v isEqual:@"settings"])size=NSMakeSize(355,492);else return;
        NSPoint anchor=NSMakePoint(NSMinX(self.panel.frame),NSMaxY(self.panel.frame));
        if(self.compact && !nextCompact)self.quoteAnchor=anchor;
        if(!self.compact && nextCompact)anchor=self.quoteAnchor;
        self.compact=nextCompact;self.panel.hasShadow=!nextCompact;[self position:anchor size:size];
    }
    if([type isEqual:@"exit"])[NSApp terminate:nil];
    if(([type isEqual:@"fx"] || [type isEqual:@"minutes"]) &&[data[@"id"] isKindOfClass:NSNumber.class]){
        NSString *url=[type isEqual:@"fx"] ? @"https://www.boc.cn/sourcedb/whpj/" : @"https://stock2.finance.sina.com.cn/futures/api/openapi.php/GlobalFuturesService.getGlobalFuturesMinLine?symbol=XAU";
        NSURLRequest *req=[NSURLRequest requestWithURL:[NSURL URLWithString:url] cachePolicy:NSURLRequestUseProtocolCachePolicy timeoutInterval:12];
        [[NSURLSession.sharedSession dataTaskWithRequest:req completionHandler:^(NSData *bytes,NSURLResponse *res,NSError *err){
            NSString *html=(!err && [(NSHTTPURLResponse *)res statusCode]==200)?[[NSString alloc] initWithData:bytes encoding:NSUTF8StringEncoding]:@"";
            dispatch_async(dispatch_get_main_queue(),^{[self.web callAsyncJavaScript:@"window.aurumReply(id,html)" arguments:@{@"id":data[@"id"],@"html":html?:@""} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];});
        }] resume];
    }
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
    decision([action.request.URL.URLByStandardizingPath isEqual:self.index.URLByStandardizingPath]?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
#ifdef AURUM_SMOKE
#include "../../tests/mac-smoke.inc"
#endif
@end
int main(int argc,const char **argv){@autoreleasepool{NSApplication *app=NSApplication.sharedApplication;__attribute__((objc_precise_lifetime)) Widget *delegate=[Widget new];app.delegate=delegate;[app run];(void)delegate;}return 0;}
