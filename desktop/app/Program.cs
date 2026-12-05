using System;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("我们的故事")]
[assembly: System.Reflection.AssemblyProduct("我们的故事")]
[assembly: System.Reflection.AssemblyCompany("Our Story")]
[assembly: System.Reflection.AssemblyVersion("0.1.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("0.1.0.0")]

namespace OurStory
{
    static class Program
    {
        private static Mutex mutex;

        [STAThread]
        static void Main()
        {
            bool created;
            mutex = new Mutex(true, "OurStory.Desktop.SingleInstance", out created);
            if (!created)
            {
                MessageBox.Show("《我们的故事》已经在运行。", "我们的故事",
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }

    sealed class MainForm : Form
    {
        private readonly string appRoot;
        private readonly string distRoot;
        private WebView2 web;
        private bool booted;

        public MainForm()
        {
            appRoot = AppDomain.CurrentDomain.BaseDirectory;
            distRoot = Path.Combine(appRoot, "dist");

            Text = "我们的故事 · 青禾";
            Width = 1280;
            Height = 800;
            MinimumSize = new Size(1200, 760);
            StartPosition = FormStartPosition.CenterScreen;
            WindowState = FormWindowState.Maximized;
            BackColor = Color.FromArgb(20, 27, 19);
            try { Icon = new Icon(Path.Combine(appRoot, "app.ico")); } catch { }

            var menu = new MenuStrip();
            menu.BackColor = Color.FromArgb(247, 241, 229);
            menu.ForeColor = Color.FromArgb(35, 48, 31);
            var home = new ToolStripMenuItem("返回菜单");
            var story = new ToolStripMenuItem("故事模式");
            var town = new ToolStripMenuItem("小镇 · 3D");
            home.Click += delegate { Navigate("desktop.html"); };
            story.Click += delegate { Navigate("index.html"); };
            town.Click += delegate { Navigate("game/qinghe-3d/index.html"); };
            menu.Items.Add(home);
            menu.Items.Add(story);
            menu.Items.Add(town);
            MainMenuStrip = menu;
            Controls.Add(menu);

            web = new WebView2();
            web.Dock = DockStyle.Fill;
            Controls.Add(web);
            web.BringToFront();

            Load += OnLoad;
        }

        private async void OnLoad(object sender, EventArgs e)
        {
            if (booted) return;
            booted = true;
            try
            {
                string userData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "OurStory", "WebView2");
                Directory.CreateDirectory(userData);
                var env = await CoreWebView2Environment.CreateAsync(null, userData, null);
                await web.EnsureCoreWebView2Async(env);
                var core = web.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs args)
                {
                    args.Handled = true;
                    string uri = args.Uri;
                    BeginInvoke(new Action(delegate { core.Navigate(uri); }));
                };
                core.SetVirtualHostNameToFolderMapping(
                    "app.local", distRoot, CoreWebView2HostResourceAccessKind.Allow);
                core.Navigate("https://app.local/desktop.html");
            }
            catch (Exception error)
            {
                MessageBox.Show(
                    "无法启动内置浏览器（WebView2）。\n\n" +
                    "请先安装 Microsoft Edge WebView2 Runtime：\n" +
                    "https://developer.microsoft.com/microsoft-edge/webview2/\n\n" +
                    error.Message,
                    "我们的故事", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private void Navigate(string relative)
        {
            if (web != null && web.CoreWebView2 != null)
                web.CoreWebView2.Navigate("https://app.local/" + relative);
        }
    }
}
