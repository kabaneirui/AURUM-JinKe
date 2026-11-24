using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Screen = System.Windows.Forms.Screen;
using PointPx = System.Drawing.Point;

namespace Aurum {
    internal static class Program {
        [STAThread] static void Main() { new Application().Run(new QuoteWindow()); }
    }
    internal sealed class QuoteWindow : Window {
        private const string Url="https://aurum.local/index.html";
        private readonly string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AurumQuote");
        // A normal HWND-hosted WebView leaves an opaque rectangle in a layered window.
        private readonly WebView2CompositionControl web=new WebView2CompositionControl();
        private readonly HttpClient client=new HttpClient {Timeout=TimeSpan.FromSeconds(12)};
        private readonly JavaScriptSerializer json=new JavaScriptSerializer();
        private string page="quote";
        private PointPx quoteAnchor;
        private bool closed;
        private IntPtr Hwnd=>new WindowInteropHelper(this).Handle;
        [DllImport("user32.dll")] static extern bool ReleaseCapture();
        [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int m,IntPtr w,IntPtr l);
        [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int width,int height,uint flags);
        internal QuoteWindow() {
            Title="金刻 · 黄金悬浮窗";WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;AllowsTransparency=true;Topmost=true;
            Background=Brushes.Transparent;Width=222;Height=56;WindowStartupLocation=WindowStartupLocation.Manual;
            web.DefaultBackgroundColor=System.Drawing.Color.Transparent;Content=web;
            SourceInitialized+=(_,__)=>{
                var screen=Screen.PrimaryScreen.WorkingArea;var point=new PointPx(screen.Right-245,screen.Top+24);
                try {var p=File.ReadAllLines(Path.Combine(profile,"position.txt"));point=new PointPx(int.Parse(p[0]),int.Parse(p[1]));} catch {}
                SizePage(point);
            };
            Loaded+=async (_,__)=>{try {
                Directory.CreateDirectory(profile);
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(profile,"Browser"));await web.EnsureCoreWebView2Async(env);
                var core=web.CoreWebView2;core.SetVirtualHostNameToFolderMapping("aurum.local",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"web"),CoreWebView2HostResourceAccessKind.DenyCors);
                core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=false;core.Settings.IsZoomControlEnabled=false;core.Settings.IsStatusBarEnabled=false;
                core.NavigationStarting+=(s,e)=> {if(e.Uri!=Url)e.Cancel=true;};core.NewWindowRequested+=(s,e)=>e.Handled=true;core.WebMessageReceived+=Message;core.Navigate(Url);
            } catch(Exception ex) { if(!closed){MessageBox.Show("无法启动悬浮窗。请确认已安装 Microsoft Edge WebView2 Runtime，并完整解压程序。\n\n"+ex.Message,"金刻");Close();} } };
            DpiChanged+=(_,__)=>Dispatcher.BeginInvoke(new Action(()=>{if(!closed)SizePage(Origin());}));
            Closing+=(_,__)=>{var p=page=="quote"?Origin():quoteAnchor;try{Directory.CreateDirectory(profile);File.WriteAllLines(Path.Combine(profile,"position.txt"),new[]{p.X.ToString(),p.Y.ToString()});}catch{}};
            Closed+=(_,__)=>{closed=true;web.Dispose();client.Dispose();};
        }
        private PointPx Origin(){var p=PointToScreen(new System.Windows.Point(0,0));return new PointPx((int)p.X,(int)p.Y);}
        private void SizePage(PointPx point){
            double scale=GetDpiForWindow(Hwnd)/96d;var rect=Screen.FromPoint(point).WorkingArea;
            int w=(int)Math.Min(rect.Width,Math.Round((page=="quote"?222:page=="chart"?390:355)*scale));
            int h=(int)Math.Min(rect.Height,Math.Round((page=="quote"?56:page=="chart"?445:492)*scale));
            Width=w/scale;Height=h/scale;
            SetWindowPos(Hwnd,IntPtr.Zero,Math.Max(rect.Left,Math.Min(rect.Right-w,point.X)),Math.Max(rect.Top,Math.Min(rect.Bottom-h,point.Y)),w,h,0x14);
        }
        private async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
            if(e.Source!=Url||closed)return;
            var m=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);if(m==null||!m.ContainsKey("type"))return;
            switch(m["type"] as string){
                case "view":var p=m["view"] as string;if(p=="chart"||p=="quote"||p=="settings"){var pos=Origin();if(page=="quote")quoteAnchor=pos;else if(p=="quote")pos=quoteAnchor;page=p;SizePage(pos);}break;
                case "drag":ReleaseCapture();SendMessage(Hwnd,0xA1,(IntPtr)2,IntPtr.Zero);break;
                case "exit":Close();break;
                case "minutes":
                case "fx":if(!(m["id"] is int id))break;string html="";try{html=await client.GetStringAsync((string)m["type"]=="fx" ? "https://www.boc.cn/sourcedb/whpj/" : "https://stock2.finance.sina.com.cn/futures/api/openapi.php/GlobalFuturesService.getGlobalFuturesMinLine?symbol=XAU");}catch(HttpRequestException){}catch(OperationCanceledException){} if(!closed && web.CoreWebView2!=null)await web.ExecuteScriptAsync("window.aurumReply("+id.ToString(CultureInfo.InvariantCulture)+","+json.Serialize(html)+")");break;
            }
        }
    }
}
