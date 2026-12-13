import UIKit
import WebKit
import AVFoundation

private let background = UIColor(red: 0x0D / 255.0, green: 0x0B / 255.0, blue: 0x14 / 255.0, alpha: 1)

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // "Playback" keeps music going with the silent switch on and when the iPhone is locked.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
        try? AVAudioSession.sharedInstance().setActive(true)

        let w = UIWindow(frame: UIScreen.main.bounds)
        w.backgroundColor = background
        w.rootViewController = WebViewController()
        w.makeKeyAndVisible()
        window = w
        return true
    }
}

/// Hosts the Musiz Musi web app (bundled in the "www" folder) in a full-screen WKWebView.
final class WebViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(AppSchemeHandler(), forURLScheme: "musiz")
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.allowsAirPlayForMediaPlayback = true
        cfg.websiteDataStore = .default()
        cfg.userContentController.add(self, name: "musiz")

        web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = false
        web.backgroundColor = background
        web.scrollView.backgroundColor = background
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = false
        web.navigationDelegate = self
        web.uiDelegate = self
        if #available(iOS 16.4, *) { web.isInspectable = true }
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.load(URLRequest(url: URL(string: "musiz://app/index.html")!))
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    /// Files the app wants to save (backup, trimmed audio, playlist export) go to the iOS share sheet ("Save to Files").
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if (body["type"] as? String) == "browse", let s = body["url"] as? String, let u = URL(string: s) {
            let b = BrowserViewController(url: u) { [weak self] link, mode in self?.deliver(link: link, mode: mode) }
            b.modalPresentationStyle = .fullScreen
            present(b, animated: true)
            return
        }
        guard (body["type"] as? String) == "save",
              let name = body["name"] as? String,
              let b64 = body["data"] as? String,
              let data = Data(base64Encoded: b64) else { return }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try data.write(to: url, options: .atomic) } catch { return }
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let pop = share.popoverPresentationController {
            pop.sourceView = view
            pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        present(share, animated: true)
    }

    /// A link chosen in the in-app browser goes to the Downloader screen.
    func deliver(link: String, mode: String) {
        func q(_ s: String) -> String {
            let d = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
            let a = String(data: d, encoding: .utf8) ?? "[\"\"]"
            return String(a.dropFirst().dropLast())
        }
        web.evaluateJavaScript("window.MusizNative && MusizNative.link(\(q(link)), \(q(mode)))", completionHandler: nil)
    }

    /// Links to websites open in Safari instead of inside the player.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, let scheme = url.scheme?.lowercased(),
           scheme == "http" || scheme == "https", action.targetFrame?.isMainFrame ?? true {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    /// If iOS kills the page in the background, bring it back.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // window.alert / window.confirm support
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }
}

/// Serves the bundled web app at musiz://app/… (a real origin, so storage and audio work normally).
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL = Bundle.main.url(forResource: "www", withExtension: nil)!

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            let resp = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain"])!
            task.didReceive(resp)
            task.didReceive(Data())
            task.didFinish()
            return
        }
        let headers = [
            "Content-Type": AppSchemeHandler.mime(file.pathExtension),
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
        ]
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(resp)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { }

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "json", "webmanifest": return "application/json"
        default: return "application/octet-stream"
        }
    }
}

/// In-app browser for YouTube, Instagram, ... with a Download button that hands the page link to Musiz Musi.
final class BrowserViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let startURL: URL
    private let onPick: (String, String) -> Void
    private var web: WKWebView!
    private let titleLabel = UILabel()
    private let progress = UIProgressView(progressViewStyle: .bar)
    private var observers: [NSKeyValueObservation] = []

    init(url: URL, onPick: @escaping (String, String) -> Void) {
        self.startURL = url
        self.onPick = onPick
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = background

        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.websiteDataStore = .default()
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.translatesAutoresizingMaskIntoConstraints = false

        let close = UIButton(type: .system)
        close.setImage(UIImage(systemName: "xmark"), for: .normal)
        close.tintColor = .white
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)

        let back = UIButton(type: .system)
        back.setImage(UIImage(systemName: "chevron.left"), for: .normal)
        back.tintColor = .white
        back.addTarget(self, action: #selector(backTapped), for: .touchUpInside)

        titleLabel.textColor = UIColor(white: 0.85, alpha: 1)
        titleLabel.font = .systemFont(ofSize: 13)
        titleLabel.lineBreakMode = .byTruncatingTail
        titleLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        var c = UIButton.Configuration.filled()
        c.title = "Download"
        c.image = UIImage(systemName: "arrow.down.circle.fill")
        c.imagePadding = 6
        c.cornerStyle = .capsule
        c.baseBackgroundColor = UIColor(red: 0.66, green: 0.33, blue: 0.97, alpha: 1)
        c.baseForegroundColor = .white
        let dl = UIButton(configuration: c)
        dl.addTarget(self, action: #selector(downloadTapped), for: .touchUpInside)
        dl.setContentCompressionResistancePriority(.required, for: .horizontal)

        let bar = UIStackView(arrangedSubviews: [close, back, titleLabel, dl])
        bar.axis = .horizontal
        bar.alignment = .center
        bar.spacing = 6
        bar.translatesAutoresizingMaskIntoConstraints = false
        progress.translatesAutoresizingMaskIntoConstraints = false
        progress.progressTintColor = UIColor(red: 0.93, green: 0.28, blue: 0.6, alpha: 1)

        view.addSubview(bar)
        view.addSubview(progress)
        view.addSubview(web)
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: g.topAnchor, constant: 4),
            bar.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 8),
            bar.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -8),
            bar.heightAnchor.constraint(equalToConstant: 44),
            close.widthAnchor.constraint(equalToConstant: 36),
            back.widthAnchor.constraint(equalToConstant: 36),
            progress.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 4),
            progress.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progress.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.topAnchor.constraint(equalTo: progress.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        observers.append(web.observe(\.estimatedProgress) { [weak self] w, _ in
            self?.progress.progress = Float(w.estimatedProgress)
            self?.progress.isHidden = w.estimatedProgress >= 1
        })
        observers.append(web.observe(\.title) { [weak self] w, _ in
            self?.titleLabel.text = (w.title?.isEmpty == false) ? w.title : w.url?.host
        })
        web.load(URLRequest(url: startURL))
    }

    @objc private func closeTapped() { dismiss(animated: true) }
    @objc private func backTapped() { if web.canGoBack { web.goBack() } else { dismiss(animated: true) } }

    @objc private func downloadTapped() {
        guard let link = web.url?.absoluteString, link.hasPrefix("http") else { return }
        let sheet = UIAlertController(title: "Download this as", message: nil, preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "Audio (song)", style: .default) { [weak self] _ in self?.pick(link, "audio") })
        sheet.addAction(UIAlertAction(title: "Video", style: .default) { [weak self] _ in self?.pick(link, "video") })
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        if let pop = sheet.popoverPresentationController {
            pop.sourceView = view
            pop.sourceRect = CGRect(x: view.bounds.maxX - 60, y: view.safeAreaInsets.top + 30, width: 1, height: 1)
        }
        present(sheet, animated: true)
    }

    private func pick(_ link: String, _ mode: String) {
        dismiss(animated: true) { [onPick] in onPick(link, mode) }
    }

    // Pages that try to open a new window load here instead.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil, let u = navigationAction.request.url { webView.load(URLRequest(url: u)) }
        return nil
    }

    // Stay in this browser instead of jumping to the YouTube / Instagram apps.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let s = action.request.url?.scheme?.lowercased() ?? ""
        decisionHandler(s == "http" || s == "https" || s == "about" || s == "blob" || s == "data" ? .allow : .cancel)
    }
}
