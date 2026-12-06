    /* ==========================================================================
       SINGLE SOURCE OF TRUTH: SOLUTION CATALOG DATASET
       ========================================================================== */
    const SOLUTIONS_CATALOG = [
      // --- NETWORKING ---
      {
        id: "net-mesh-ap",
        category: "Networking",
        name: "Tri-Band Mesh & Fast Roaming (802.11k/v/r)",
        summary: "Zero-handoff Wi-Fi 7 backhaul steering across upstairs, main floor, and patio access points.",
        setupSeconds: 4,
        requirements: ["2+ 802.11k/v/r APs", "Wired or 6GHz Backhaul"],
        telemetry: { latency: "1.8 ms", throughput: "2.4 Gbps", vlan: "VLAN 10 (LAN)" },
        cliSnippet: `uci set wireless.default_radio0.ieee80211r='1'\nuci set wireless.default_radio0.ieee80211k='1'\nuci set wireless.default_radio0.ieee80211v='1'\nuci set wireless.default_radio0.ft_over_ds='1'\nuci commit wireless && wifi reload`,
        checklist: [
          "Enable 802.11r Fast BSS Transition mobility domain",
          "Configure minimum RSSI threshold (-72 dBm) for sticky clients",
          "Verify wired Ethernet backhaul loop protection (RSTP)"
        ]
      },
      {
        id: "net-vlan-seg",
        category: "Networking",
        name: "4-Zone VLAN Trunk Segmentation",
        summary: "Isolates Trusted LAN (10), Guest (20), IoT/Cameras (30), and Lab/Servers (40) on managed switches.",
        setupSeconds: 5,
        requirements: ["802.1Q Managed Switch", "Trunk Port eth1"],
        telemetry: { latency: "0.4 ms", throughput: "10 Gbps", vlan: "Trunk 10,20,30,40" },
        cliSnippet: `ip link add link eth1 name eth1.10 type vlan id 10\nip link add link eth1 name eth1.30 type vlan id 30\nip addr add 10.10.10.1/24 dev eth1.10\nip addr add 10.10.30.1/24 dev eth1.30\nip link set eth1.10 up && ip link set eth1.30 up`,
        checklist: [
          "Tag switch uplink port with VLAN IDs 10, 20, 30, 40",
          "Block inter-VLAN routing from VLAN 30 to VLAN 10",
          "Assign DHCP pools per subnet with isolated DNS"
        ]
      },
      {
        id: "net-ddns-forward",
        category: "Networking",
        name: "Encrypted DDNS & Reverse Proxy Preset",
        summary: "Updates dynamic residential WAN IP every 60s with automated TLS certificates and split-horizon DNS.",
        setupSeconds: 3,
        requirements: ["Public IPv4/IPv6 WAN", "Domain Zone Token"],
        telemetry: { latency: "12 ms", throughput: "1.0 Gbps", vlan: "WAN / VLAN 40" },
        cliSnippet: `ddclient -daemon=60 -protocol=cloudflare \\\n  -zone=home.example.net -ttl=120 \\\n  -use=web -web=https://1.1.1.1/cdn-cgi/trace`,
        checklist: [
          "Bind API token with scoped DNS edit permissions",
          "Enable hairpin NAT / split-horizon local resolution",
          "Verify ACME TLS-ALPN-01 auto-renewal timer"
        ]
      },
      {
        id: "net-guest-wifi",
        category: "Networking",
        name: "Captive Guest Wi-Fi & Client Isolation",
        summary: "One-click visitor SSID with L2 client isolation, bandwidth cap (50 Mbps), and auto-expiring QR pass.",
        setupSeconds: 3,
        requirements: ["Dual-band AP", "VLAN 20"],
        telemetry: { latency: "3.1 ms", throughput: "50 Mbps Cap", vlan: "VLAN 20 (Guest)" },
        cliSnippet: `uci set wireless.guest=wifi-iface\nuci set wireless.guest.network='guest'\nuci set wireless.guest.isolate='1'\nuci set sqm.guest.download='51200'\nuci commit && /etc/init.d/network reload`,
        checklist: [
          "Enable AP client isolation (block peer-to-peer ARP)",
          "Drop RFC1918 private subnet access from Guest firewall zone",
          "Enforce Cloudflare Family malware-filtering DNS"
        ]
      },
      {
        id: "net-qos-cake",
        category: "Networking",
        name: "CAKE Smart Queue & Bufferbloat QoS",
        summary: "Eliminates latency spikes during heavy uploads so gaming, VoIP, and 4K calls stay jitter-free.",
        setupSeconds: 4,
        requirements: ["WAN Interface", "Linux tc-cake"],
        telemetry: { latency: "+0.9 ms load", throughput: "940 Mbps", vlan: "WAN Edge" },
        cliSnippet: `tc qdisc replace dev wan0 root cake bandwidth 920mbit diffserv4 dual-srchost nat\ntc qdisc replace dev ifb4wan0 root cake bandwidth 920mbit diffserv4 dual-dsthost nat ingress`,
        checklist: [
          "Set egress/ingress shaper to 95% of measured line rate",
          "Enable per-host fairness (dual-srchost / dual-dsthost)",
          "Verify A+ bufferbloat grade (< 5ms loaded jitter)"
        ]
      },

      // --- STORAGE ---
      {
        id: "sto-smb-nas",
        category: "Storage",
        name: "Multi-Channel SMB3 & Time Machine NAS",
        summary: "High-speed NVMe-cached file shares for macOS Time Machine, Windows, and Linux workstations.",
        setupSeconds: 5,
        requirements: ["ZFS/Btrfs Pool", "2.5GbE+ NIC"],
        telemetry: { latency: "0.7 ms", throughput: "285 MB/s", vlan: "VLAN 10 / 40" },
        cliSnippet: `[MediaVault]\n  path = /mnt/tank/vault\n  valid users = @family\n  server multi channel support = yes\n  vfs objects = fruit streams_xattr\n  fruit:time machine = yes`,
        checklist: [
          "Enable SMB3 Multichannel and multichannel RSS",
          "Apply Apple Spotlight & Time Machine vfs_fruit flags",
          "Set per-user quota limits on backup datasets"
        ]
      },
      {
        id: "sto-photo-sync",
        category: "Storage",
        name: "Automated Mobile Photo & Device Backup",
        summary: "Local Wi-Fi background ingestion for iOS/Android camera rolls with automatic EXIF deduplication.",
        setupSeconds: 4,
        requirements: ["Docker / Podman", "500GB+ Array"],
        telemetry: { latency: "1.4 ms", throughput: "140 MB/s", vlan: "VLAN 10" },
        cliSnippet: `rsync -avh --ignore-existing --progress \\\n  /srv/ingest/mobile/ /mnt/tank/photos/$(date +%Y)/`,
        checklist: [
          "Provision append-only staging folder for mobile sync",
          "Schedule nightly perceptual hash deduplication",
          "Generate read-only family album share links"
        ]
      },
      {
        id: "sto-raid-snap",
        category: "Storage",
        name: "Immutable ZFS Snapshot & Scrub Policy",
        summary: "Hourly copy-on-write snapshots with ransomware hold locks and monthly silent bit-rot scrubs.",
        setupSeconds: 3,
        requirements: ["ZFS RAIDZ1/Mirror", "sanoid/syncoid"],
        telemetry: { latency: "0.2 ms", throughput: "Snap < 1s", vlan: "Storage Bus" },
        cliSnippet: `zfs set snapdir=visible tank/vault\nzfs snapshot -r tank/vault@auto-$(date +%Y%m%d-%H%M)\nzpool scrub tank`,
        checklist: [
          "Configure retention: 24 hourly, 14 daily, 6 monthly",
          "Enable ZFS lz4 compression and atime=off",
          "Schedule monthly pool scrub with SMART alert webhook"
        ]
      },
      {
        id: "sto-cold-archive",
        category: "Storage",
        name: "Encrypted Offsite Cold-Storage Sync",
        summary: "Client-side ChaCha20-Poly1305 encrypted nightly replication to cold USB vault or S3 bucket.",
        setupSeconds: 5,
        requirements: ["Restic / Rclone", "32-byte Key"],
        telemetry: { latency: "N/A (Async)", throughput: "95 MB/s", vlan: "VLAN 40" },
        cliSnippet: `restic -r /mnt/cold-vault/repo backup /mnt/tank/vault \\\n  --exclude-caches --compression auto\nrestic -r /mnt/cold-vault/repo forget --keep-daily 30 --prune`,
        checklist: [
          "Verify offline recovery key stored in password manager",
          "Run dry-run integrity check on 5% random pack files",
          "Enforce bandwidth cap during daytime hours"
        ]
      },

      // --- SECURITY ---
      {
        id: "sec-wireguard",
        category: "Security",
        name: "WireGuard Zero-Trust Remote VPN",
        summary: "Sub-millisecond kernel VPN with split-tunnel LAN access and instant QR provisioning for phones.",
        setupSeconds: 3,
        requirements: ["UDP Port 51820", "WireGuard Kernel"],
        telemetry: { latency: "+1.1 ms", throughput: "890 Mbps", vlan: "wg0 → All" },
        cliSnippet: `wg genkey | tee /etc/wireguard/server.key | wg pubkey > /etc/wireguard/server.pub\nwg set wg0 listen-port 51820 private-key /etc/wireguard/server.key\nip link set up dev wg0`,
        checklist: [
          "Generate Curve25519 keypair + PresharedKey per peer",
          "Restrict AllowedIPs to home subnets (10.10.0.0/16)",
          "Enable kill-switch on untrusted public Wi-Fi"
        ]
      },
      {
        id: "sec-dns-sinkhole",
        category: "Security",
        name: "DNS Ad, Tracker & Malware Sinkhole",
        summary: "Network-wide encrypted DNS-over-HTTPS resolver blocking 180k+ ad, telemetry, and phishing domains.",
        setupSeconds: 3,
        requirements: ["Port 53/853", "Unbound Recursive"],
        telemetry: { latency: "1.2 ms cache", throughput: "14k qps", vlan: "All VLANs" },
        cliSnippet: `iptables -t nat -A PREROUTING -i eth1.10 -p udp --dport 53 -j REDIRECT --to-ports 5353\niptables -t nat -A PREROUTING -i eth1.10 -p tcp --dport 53 -j REDIRECT --to-ports 5353`,
        checklist: [
          "Intercept rogue hardcoded DNS (port 53/853) transparently",
          "Enable local Unbound DNSSEC root validation",
          "Allowlist essential smart-TV firmware update endpoints"
        ]
      },
      {
        id: "sec-firewall-baseline",
        category: "Security",
        name: "Stateful Edge Firewall & UPnP Lockdown",
        summary: "Disables insecure UPnP port-mapping, enables SYN flood protection, and blocks inbound WAN probes.",
        setupSeconds: 2,
        requirements: ["nftables / pf", "WAN Gateway"],
        telemetry: { latency: "0.1 ms", throughput: "10 Gbps", vlan: "Edge WAN" },
        cliSnippet: `nft add rule inet filter input iifname "wan0" ct state invalid drop\nnft add rule inet filter input iifname "wan0" tcp flags syn limit rate 25/second accept\nsystemctl disable --now miniupnpd`,
        checklist: [
          "Disable automatic UPnP and NAT-PMP pinhole creation",
          "Drop invalid TCP state packets at ingress",
          "Enable bogon & martian source address filtering"
        ]
      },
      {
        id: "sec-iot-cage",
        category: "Security",
        name: "Camera & IoT Air-Gap Cage (VLAN 30)",
        summary: "Prevents IP cameras and smart plugs from phoning home to unknown clouds while keeping local NVR live.",
        setupSeconds: 4,
        requirements: ["VLAN 30", "Local NVR / MQTT"],
        telemetry: { latency: "0.6 ms", throughput: "1 Gbps", vlan: "VLAN 30 Isolated" },
        cliSnippet: `nft add rule inet filter forward iifname "eth1.30" oifname "wan0" drop\nnft add rule inet filter forward iifname "eth1.10" oifname "eth1.30" accept\nnft add rule inet filter forward iifname "eth1.30" oifname "eth1.10" ct state established,related accept`,
        checklist: [
          "Drop all outbound WAN packets from camera subnet",
          "Allow local NTP time sync from gateway (10.10.30.1)",
          "Permit established RTSP streams to local NVR only"
        ]
      },

      // --- MEDIA PLAYERS ---
      {
        id: "med-jellyfin-server",
        category: "Media Players",
        name: "Hardware-Accelerated Local Media Server",
        summary: "Direct-plays 4K HDR10/Dolby Vision libraries across living room TVs with zero cloud accounts.",
        setupSeconds: 5,
        requirements: ["Intel QuickSync / VAAPI", "Media Share"],
        telemetry: { latency: "2.4 ms", throughput: "120 Mbps 4K", vlan: "VLAN 10" },
        cliSnippet: `docker run -d --name media-core --net=host \\\n  --device=/dev/dri:/dev/dri \\\n  -v /mnt/tank/media:/media:ro local/media-engine:latest`,
        checklist: [
          "Pass /dev/dri render node for low-power VAAPI decode",
          "Configure direct-play profiles for Apple TV & Shield",
          "Enable Trickplay chapter thumbnail extraction"
        ]
      },
      {
        id: "med-cast-bridge",
        category: "Media Players",
        name: "Cross-VLAN mDNS, AirPlay & DLNA Bridge",
        summary: "Reflects Bonjour/Avahi discovery across subnets so phones on VLAN 10 can cast to TVs on VLAN 30.",
        setupSeconds: 3,
        requirements: ["Avahi Daemon", "UDP 5353"],
        telemetry: { latency: "1.5 ms", throughput: "Control Plane", vlan: "VLAN 10 ↔ 30" },
        cliSnippet: `sed -i 's/#enable-reflector=no/enable-reflector=yes/' /etc/avahi/avahi-daemon.conf\nsed -i 's/#allow-interfaces=/allow-interfaces=eth1.10,eth1.30/' /etc/avahi/avahi-daemon.conf\nsystemctl restart avahi-daemon`,
        checklist: [
          "Enable Avahi mDNS reflector strictly between VLAN 10 & 30",
          "Allow AirPlay TCP/UDP ephemeral return ports",
          "Verify zero multicast storm amplification"
        ]
      },
      {
        id: "med-multiroom-sync",
        category: "Media Players",
        name: "Phase-Locked Multi-Room Audio Sync",
        summary: "Synchronizes lossless FLAC playback across kitchen, office, and patio speakers within < 0.2ms drift.",
        setupSeconds: 4,
        requirements: ["Snapcast / AirPlay 2", "NTP/PTP Clock"],
        telemetry: { latency: "0.18 ms drift", throughput: "1.4 Mbps FLAC", vlan: "VLAN 10" },
        cliSnippet: `snapserver --stream.source="pipe:///tmp/snapfifo?name=HiFi&sampleformat=48000:16:2" \\\n  --stream.buffer=800 --http.enabled=true`,
        checklist: [
          "Sync speaker clocks against local Chrony NTP stratum",
          "Set 800ms jitter buffer for Wi-Fi endpoint stability",
          "Group zones into Downstairs & Whole-Home presets"
        ]
      },
      {
        id: "med-transcode-profile",
        category: "Media Players",
        name: "Adaptive Mobile Bitrate Transcoder",
        summary: "Dynamically transcodes high-bitrate REMUX files to AV1/HEVC 8Mbps when streaming over cellular VPN.",
        setupSeconds: 4,
        requirements: ["GPU Encoder", "WireGuard VPN"],
        telemetry: { latency: "18 ms encode", throughput: "8 Mbps Cap", vlan: "wg0 / VLAN 40" },
        cliSnippet: `ffmpeg -hwaccel vaapi -i input.mkv -c:v hevc_vaapi -b:v 8M -maxrate 10M -bufsize 16M -c:a libopus -b:a 160k out.m3u8`,
        checklist: [
          "Cap remote cellular streams to 1080p 8Mbps HEVC",
          "Store HLS transcode segments in /dev/shm RAM disk",
          "Auto-purge orphaned segments after 120 seconds"
        ]
      },

      // --- SMART HOME / AUTOMATION ---
      {
        id: "auto-matter-thread",
        category: "Automation",
        name: "Local Matter & Thread Border Router",
        summary: "Bridges low-power Thread sensors and Matter bulbs directly into local automation without cloud hubs.",
        setupSeconds: 4,
        requirements: ["802.15.4 USB Radio", "IPv6 SLAAC"],
        telemetry: { latency: "9 ms mesh", throughput: "250 kbps", vlan: "VLAN 30" },
        cliSnippet: `ot-ctl dataset init new\not-ctl dataset commit active\not-ctl ifconfig up && ot-ctl thread start`,
        checklist: [
          "Enable IPv6 Router Advertisements (RA) on VLAN 30",
          "Backup Thread operational dataset hex credentials",
          "Bind local MQTT broker bridge on port 1883"
        ]
      },
      {
        id: "auto-presence-energy",
        category: "Automation",
        name: "Wi-Fi Presence & Standby Power Shedder",
        summary: "Detects when all household phones leave the APs and powers down studio monitors and PoE accents.",
        setupSeconds: 3,
        requirements: ["AP ARP Webhook", "Smart PDU / PoE"],
        telemetry: { latency: "5s debounce", throughput: "Saves ~140W", vlan: "VLAN 10 → 30" },
        cliSnippet: `snmpwalk -v2c -c public 10.10.10.2 1.3.6.1.2.1.105.1.1.1.3\n# Toggle PoE port 8 admin status off when away`,
        checklist: [
          "Configure 5-minute departure debounce to avoid false triggers",
          "Whitelist critical NAS, router, and fridge circuits",
          "Restore PoE power immediately upon WireGuard or Wi-Fi join"
        ]
      }
    ];

    /* ==========================================================================
       MODEL: CENTRAL APPLICATION STATE & PURE DATA SELECTORS
       ========================================================================== */
    const STORAGE_KEY = "netforge_home_state_v1";

    const Model = {
      state: {
        solutions: structuredClone(SOLUTIONS_CATALOG),
        activeIds: new Set(["net-vlan-seg", "sec-firewall-baseline", "sec-dns-sinkhole"]),
        deployingProgress: new Map(), // id -> 0..100
        stackQueue: new Set(["net-qos-cake", "sec-wireguard", "sto-smb-nas"]),
        completedChecklist: new Map(), // id -> Set<index>
        selectedCategory: "All",
        searchQuery: "",
        sortBy: "featured",
        activeDetailId: null,
        theme: "dark",
        motion: "normal"
      },

      init() {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.activeIds)) {
              this.state.activeIds = new Set(parsed.activeIds);
            }
            if (Array.isArray(parsed.stackQueue)) {
              this.state.stackQueue = new Set(parsed.stackQueue);
            }
            if (parsed.theme && ["dark", "light", "contrast"].includes(parsed.theme)) {
              this.state.theme = parsed.theme;
            }
            if (parsed.completedChecklist && typeof parsed.completedChecklist === "object") {
              Object.entries(parsed.completedChecklist).forEach(([k, arr]) => {
                if (Array.isArray(arr)) this.state.completedChecklist.set(k, new Set(arr));
              });
            }
          }
        } catch {
          // Graceful fallback when localStorage is blocked or corrupted
        }
      },

      persist() {
        try {
          const checklistObj = {};
          this.state.completedChecklist.forEach((set, id) => {
            checklistObj[id] = Array.from(set);
          });
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            activeIds: Array.from(this.state.activeIds),
            stackQueue: Array.from(this.state.stackQueue),
            theme: this.state.theme,
            completedChecklist: checklistObj
          }));
        } catch {
          // Ignore quota or privacy mode errors
        }
      },

      getCategories() {
        const counts = new Map([["All", this.state.solutions.length]]);
        for (const item of this.state.solutions) {
          counts.set(item.category, (counts.get(item.category) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
      },

      getFilteredSolutions() {
        const q = this.state.searchQuery.trim().toLowerCase();
        const cat = this.state.selectedCategory;

        const filtered = this.state.solutions.filter((item) => {
          const matchesCat = cat === "All" || item.category === cat;
          if (!matchesCat) return false;
          if (!q) return true;
          const haystack = [
            item.name,
            item.category,
            item.summary,
            item.telemetry.vlan,
            item.cliSnippet,
            ...item.requirements
          ].join(" ").toLowerCase();
          return haystack.includes(q);
        });

        const sorted = [...filtered];
        if (this.state.sortBy === "status") {
          sorted.sort((a, b) => Number(this.state.activeIds.has(b.id)) - Number(this.state.activeIds.has(a.id)));
        } else if (this.state.sortBy === "name") {
          sorted.sort((a, b) => a.name.localeCompare(b.name));
        } else if (this.state.sortBy === "setupTime") {
          sorted.sort((a, b) => a.setupSeconds - b.setupSeconds);
        }
        return sorted;
      },

      getSolutionById(id) {
        return this.state.solutions.find((s) => s.id === id) || null;
      },

      getMetrics() {
        const total = this.state.solutions.length;
        const active = this.state.activeIds.size;
        const queued = this.state.stackQueue.size;
        const activeCategories = new Set(
          this.state.solutions.filter((s) => this.state.activeIds.has(s.id)).map((s) => s.category)
        ).size;
        return { total, active, queued, activeCategories };
      },

      toggleStackItem(id) {
        if (this.state.stackQueue.has(id)) {
          this.state.stackQueue.delete(id);
        } else {
          this.state.stackQueue.add(id);
        }
        this.persist();
      },

      toggleChecklistStep(solutionId, stepIndex) {
        if (!this.state.completedChecklist.has(solutionId)) {
          this.state.completedChecklist.set(solutionId, new Set());
        }
        const set = this.state.completedChecklist.get(solutionId);
        if (set.has(stepIndex)) set.delete(stepIndex);
        else set.add(stepIndex);
        this.persist();
      },

      deactivateSolution(id) {
        this.state.activeIds.delete(id);
        this.state.deployingProgress.delete(id);
        this.persist();
      },

      completeDeployment(id) {
        this.state.deployingProgress.delete(id);
        this.state.activeIds.add(id);
        this.persist();
      },

      cycleTheme() {
        const order = ["dark", "light", "contrast"];
        const next = order[(order.indexOf(this.state.theme) + 1) % order.length];
        this.state.theme = next;
        this.persist();
        return next;
      }
    };

    /* ==========================================================================
       VIEW: PURE DOM RENDERERS & UI TEMPLATE BUILDERS
       ========================================================================== */
    const View = {
      els: {
        kpiStrip: document.getElementById("kpi-strip"),
        categoryPills: document.getElementById("category-pills"),
        solutionsGrid: document.getElementById("solutions-grid"),
        resultsLive: document.getElementById("results-live-status"),
        stackBadge: document.getElementById("stack-badge-count"),
        themeLabel: document.getElementById("theme-label"),
        detailDialog: document.getElementById("detail-dialog"),
        detailContent: document.getElementById("detail-dialog-content"),
        stackDialog: document.getElementById("stack-dialog"),
        stackContent: document.getElementById("stack-dialog-content"),
        capDialog: document.getElementById("capabilities-dialog"),
        capContent: document.getElementById("capabilities-dialog-content"),
        toastRegion: document.getElementById("toast-region")
      },

      createEl(tag, attrs = {}, children = []) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
          if (k === "className") el.className = v;
          else if (k === "textContent") el.textContent = v;
          else if (k.startsWith("data-")) el.setAttribute(k, v);
          else el.setAttribute(k, v);
        }
        for (const child of children) {
          if (typeof child === "string") el.append(document.createTextNode(child));
          else if (child) el.append(child);
        }
        return el;
      },

      applyTheme(theme) {
        document.documentElement.dataset.theme = theme;
        const names = { dark: "Dark", light: "Light", contrast: "High Contrast" };
        this.els.themeLabel.textContent = names[theme] || "Dark";
      },

      renderKPIs(metrics) {
        const items = [
          { label: "Active Services", value: `${metrics.active} / ${metrics.total}` },
          { label: "Stack Queue", value: `${metrics.queued} Ready` },
          { label: "Domains Covered", value: `${metrics.activeCategories} / 5` },
          { label: "Mesh Health", value: metrics.active >= 3 ? "99.98% Optimal" : "Baseline" }
        ];
        this.els.kpiStrip.replaceChildren(
          ...items.map((kpi) =>
            this.createEl("div", { className: "kpi-box" }, [
              this.createEl("span", { className: "kpi-label", textContent: kpi.label }),
              this.createEl("span", { className: "kpi-val", textContent: kpi.value })
            ])
          )
        );
        const nextCount = String(metrics.queued);
        if (this.els.stackBadge.textContent !== nextCount) {
          const b = this.els.stackBadge;
          b.textContent = nextCount;
          b.removeAttribute("data-bump"); void b.offsetWidth; b.setAttribute("data-bump", "");
        }
      },

      renderCategoryPills(categories, selectedCategory) {
        this.els.categoryPills.replaceChildren(
          ...categories.map((cat) =>
            this.createEl("button", {
              type: "button",
              className: "pill",
              "aria-pressed": String(cat.name === selectedCategory),
              "data-action": "select-category",
              "data-category": cat.name
            }, [
              cat.name,
              this.createEl("span", { className: "pill-count", textContent: String(cat.count) })
            ])
          )
        );
      },

      renderSolutionCard(item, { isActive, progress, inStack }) {
        const statusType = progress !== undefined ? "deploying" : isActive ? "active" : "ready";
        const statusText = progress !== undefined
          ? `Provisioning ${progress}%`
          : isActive
            ? "Active • Online"
            : `Ready (~${item.setupSeconds}s)`;

        const primaryBtnLabel = progress !== undefined
          ? `Deploying (${progress}%)...`
          : isActive
            ? "Active (Click to Stop)"
            : "One-Click Deploy";

        const children = [
          this.createEl("div", {}, [
            this.createEl("div", { className: "card-top" }, [
              this.createEl("span", { className: "cat-badge", textContent: item.category }),
              this.createEl("span", {
                className: "status-badge",
                "data-status": statusType,
                textContent: statusText
              })
            ]),
            this.createEl("h3", { className: "card-title", textContent: item.name }),
            this.createEl("p", { className: "card-summary", textContent: item.summary })
          ]),

          this.createEl("div", { className: "telemetry-row" }, [
            this.createEl("div", {}, [
              this.createEl("span", { className: "tele-label", textContent: "Latency" }),
              this.createEl("span", { className: "tele-val", textContent: item.telemetry.latency })
            ]),
            this.createEl("div", {}, [
              this.createEl("span", { className: "tele-label", textContent: "Throughput" }),
              this.createEl("span", { className: "tele-val", textContent: item.telemetry.throughput })
            ]),
            this.createEl("div", {}, [
              this.createEl("span", { className: "tele-label", textContent: "Segment" }),
              this.createEl("span", { className: "tele-val", textContent: item.telemetry.vlan })
            ])
          ])
        ];

        if (progress !== undefined) {
          children.push(
            this.createEl("div", { className: "progress-track", role: "progressbar", "aria-valuenow": String(progress), "aria-valuemin": "0", "aria-valuemax": "100" }, [
              this.createEl("div", { className: "progress-fill", style: `transform: scaleX(${progress / 100})` })
            ])
          );
        }

        children.push(
          this.createEl("div", { className: "card-actions" }, [
            this.createEl("button", {
              type: "button",
              className: isActive ? "btn btn-success btn-sm" : "btn btn-primary btn-sm",
              "data-action": "deploy-toggle",
              "data-id": item.id,
              ...(progress !== undefined ? { disabled: "true" } : {}),
              textContent: primaryBtnLabel
            }),
            this.createEl("button", {
              type: "button",
              className: "btn btn-sm",
              "data-action": "toggle-stack",
              "data-id": item.id,
              "aria-pressed": String(inStack),
              textContent: inStack ? "In Stack ✓" : "+ Stack"
            }),
            this.createEl("button", {
              type: "button",
              className: "btn btn-sm",
              "data-action": "open-detail",
              "data-id": item.id,
              textContent: "CLI & Inspect"
            })
          ])
        );

        return this.createEl("article", {
          className: "solution-card",
          "data-active": String(isActive),
          "data-id": item.id
        }, children);
      },

      renderSolutionsGrid(solutions, state) {
        if (solutions.length === 0) {
          this.els.solutionsGrid.replaceChildren(
            this.createEl("div", { className: "empty-state" }, [
              this.createEl("h3", { textContent: "No matching home network modules" }),
              this.createEl("p", { className: "text-muted text-sm", textContent: "Try clearing your search query or switching back to All categories." }),
              this.createEl("button", {
                type: "button",
                className: "btn btn-primary",
                style: "margin-top: 1rem;",
                "data-action": "reset-filters",
                textContent: "Reset Filters"
              })
            ])
          );
          this.els.resultsLive.textContent = "0 solutions match the current filter.";
          return;
        }

        const cards = solutions.map((item) =>
          this.renderSolutionCard(item, {
            isActive: state.activeIds.has(item.id),
            progress: state.deployingProgress.get(item.id),
            inStack: state.stackQueue.has(item.id)
          })
        );
        // MOTION: stagger-in only when the visible set/order changes (not on every progress tick)
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
          || document.documentElement.dataset.motion === "reduced";
        const key = solutions.map((s) => s.id).join("|");
        const listChanged = key !== this._gridKey;
        const prev = this._statusPrev || new Map();
        const nextStatus = new Map();
        cards.forEach((card, i) => {
          const st = card.querySelector(".status-badge")?.dataset.status;
          nextStatus.set(card.dataset.id, st);
          if (reducedMotion) return;
          if (listChanged) {
            if (i < 12) { card.setAttribute("data-enter", ""); card.style.setProperty("--i", String(i)); }
          } else if (st === "active" && prev.get(card.dataset.id) && prev.get(card.dataset.id) !== "active") {
            card.setAttribute("data-flash", "");
          }
        });
        this._gridKey = key;
        this._statusPrev = nextStatus;
        this.els.solutionsGrid.replaceChildren(...cards);
        this.els.resultsLive.textContent = `Showing ${solutions.length} home infrastructure solutions.`;
      },

      renderDetailModal(item, { isActive, inStack, completedSteps }) {
        if (!item) return;

        const checklistNodes = item.checklist.map((stepText, idx) => {
          const checked = completedSteps.has(idx);
          const checkbox = this.createEl("input", {
            type: "checkbox",
            "data-action": "toggle-step",
            "data-id": item.id,
            "data-step": String(idx),
            ...(checked ? { checked: "true" } : {})
          });
          return this.createEl("label", { className: "checklist-item" }, [
            checkbox,
            this.createEl("span", { textContent: stepText })
          ]);
        });

        this.els.detailContent.replaceChildren(
          this.createEl("div", { className: "dialog-header" }, [
            this.createEl("div", {}, [
              this.createEl("span", { className: "cat-badge", textContent: `${item.category} • ${item.telemetry.vlan}` }),
              this.createEl("h2", { id: "detail-title", style: "margin-top: 0.35rem;", textContent: item.name })
            ]),
            this.createEl("button", {
              type: "button",
              className: "btn btn-sm",
              "data-action": "close-dialog",
              "aria-label": "Close details",
              textContent: "Esc ✕"
            })
          ]),

          this.createEl("div", { className: "dialog-body" }, [
            this.createEl("p", { className: "text-sm", textContent: item.summary }),

            this.createEl("div", {}, [
              this.createEl("strong", { className: "text-sm", textContent: "Prerequisites: " }),
              this.createEl("span", { className: "text-sm text-muted", textContent: item.requirements.join(" • ") })
            ]),

            this.createEl("div", {}, [
              this.createEl("div", { style: "display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;" }, [
                this.createEl("strong", { className: "text-sm", textContent: "One-Click Provisioning Script / Config" }),
                this.createEl("button", {
                  type: "button",
                  className: "btn btn-sm",
                  "data-action": "copy-cli",
                  "data-id": item.id,
                  textContent: "Copy Snippet"
                })
              ]),
              this.createEl("pre", { className: "code-box" }, [
                this.createEl("code", { textContent: item.cliSnippet })
              ])
            ]),

            this.createEl("div", {}, [
              this.createEl("strong", { className: "text-sm", style: "display:block; margin-bottom:0.5rem;", textContent: "Verification Checklist" }),
              this.createEl("div", { style: "display:flex; flex-direction:column; gap:0.4rem;" }, checklistNodes)
            ])
          ]),

          this.createEl("div", { className: "dialog-footer" }, [
            this.createEl("button", {
              type: "button",
              className: "btn",
              "data-action": "toggle-stack",
              "data-id": item.id,
              textContent: inStack ? "Remove from Stack" : "Add to One-Click Stack"
            }),
            this.createEl("button", {
              type: "button",
              className: isActive ? "btn btn-success" : "btn btn-primary",
              "data-action": "deploy-toggle",
              "data-id": item.id,
              textContent: isActive ? "Active (Click to Deactivate)" : "Deploy Now"
            })
          ])
        );
      },

      renderStackDrawer(queuedItems, activeIds) {
        const listNodes = queuedItems.length === 0
          ? [this.createEl("p", { className: "text-muted text-sm", textContent: "Your One-Click Stack is empty. Click '+ Stack' on any solution card to bundle multiple services together." })]
          : queuedItems.map((item) =>
              this.createEl("div", { className: "stack-item" }, [
                this.createEl("div", {}, [
                  this.createEl("strong", { className: "text-sm", style: "display:block;", textContent: item.name }),
                  this.createEl("span", {
                    className: "text-xs text-muted",
                    textContent: `${item.category} • ${activeIds.has(item.id) ? "Already Active" : `~${item.setupSeconds}s deploy`}`
                  })
                ]),
                this.createEl("button", {
                  type: "button",
                  className: "btn btn-sm",
                  "data-action": "toggle-stack",
                  "data-id": item.id,
                  "aria-label": `Remove ${item.name} from stack`,
                  textContent: "Remove"
                })
              ])
            );

        this.els.stackContent.replaceChildren(
          this.createEl("div", { className: "dialog-header" }, [
            this.createEl("h2", { id: "stack-title", textContent: `One-Click Batch Stack (${queuedItems.length})` }),
            this.createEl("button", {
              type: "button",
              className: "btn btn-sm",
              "data-action": "close-dialog",
              textContent: "Esc ✕"
            })
          ]),
          this.createEl("div", { className: "dialog-body" }, [
            this.createEl("p", {
              className: "text-sm text-muted",
              textContent: "Provision an entire home network blueprint sequentially or export a combined shell script."
            }),
            ...listNodes
          ]),
          this.createEl("div", { className: "dialog-footer" }, [
            this.createEl("button", {
              type: "button",
              className: "btn",
              "data-action": "copy-stack-script",
              ...(queuedItems.length === 0 ? { disabled: "true" } : {}),
              textContent: "Copy Combined Script"
            }),
            this.createEl("button", {
              type: "button",
              className: "btn btn-primary",
              "data-action": "deploy-stack-all",
              ...(queuedItems.length === 0 ? { disabled: "true" } : {}),
              textContent: "Deploy Entire Stack"
            })
          ])
        );
      },

      renderCapabilitiesModal(capabilities) {
        const rows = capabilities.map((cap) =>
          this.createEl("div", { className: "cap-row" }, [
            this.createEl("div", {}, [
              this.createEl("strong", { textContent: cap.label }),
              this.createEl("p", { className: "text-muted", style: "font-size:0.78rem;", textContent: cap.desc })
            ]),
            this.createEl("span", {
              className: "status-badge",
              "data-status": cap.supported ? "active" : "ready",
              textContent: cap.supported ? "Active" : "Fallback"
            })
          ])
        );

        this.els.capContent.replaceChildren(
          this.createEl("div", { className: "dialog-header" }, [
            this.createEl("h2", { id: "cap-title", textContent: "Browser Platform Capability Inspector" }),
            this.createEl("button", {
              type: "button",
              className: "btn btn-sm",
              "data-action": "close-dialog",
              textContent: "Esc ✕"
            })
          ]),
          this.createEl("div", { className: "dialog-body" }, [
            this.createEl("p", {
              className: "text-sm text-muted",
              textContent: "Live feature detection for modern zero-dependency web APIs used in this SPA."
            }),
            this.createEl("div", {}, rows)
          ])
        );
      },

      showToast(message) {
        const toast = this.createEl("div", { className: "toast" }, [
          this.createEl("span", { textContent: message }),
          this.createEl("button", {
            type: "button",
            className: "btn btn-sm",
            textContent: "OK",
            "aria-label": "Dismiss notification"
          })
        ]);
        toast.querySelector("button").addEventListener("click", () => toast.remove());
        this.els.toastRegion.append(toast);
        setTimeout(() => {
          if (toast.isConnected) toast.remove();
        }, 3800);
      }
    };

    /* ==========================================================================
       TOPOLOGY CANVAS TELEMETRY VISUALIZER
       ========================================================================== */
    const TopologyCanvas = {
      canvas: document.getElementById("topology-canvas"),
      ctx: null,
      rafId: null,
      isVisible: true,
      tick: 0,

      init() {
        if (!this.canvas || !this.canvas.getContext) return;
        this.ctx = this.canvas.getContext("2d");

        const ro = new ResizeObserver(() => this.resize());
        ro.observe(this.canvas);

        const io = new IntersectionObserver((entries) => {
          this.isVisible = entries[0]?.isIntersecting ?? true;
          if (this.isVisible) this.start();
          else this.stop();
        });
        io.observe(this.canvas);

        document.addEventListener("visibilitychange", () => {
          if (document.hidden) this.stop();
          else if (this.isVisible) this.start();
        });

        this.resize();
        this.start();
      },

      resize() {
        if (!this.canvas || !this.ctx) return;
        const rect = this.canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.draw();
      },

      start() {
        if (this.rafId !== null) return;
        const loop = () => {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
            || document.documentElement.dataset.motion === "reduced";
          if (!reduced) this.tick += 0.025;
          this.draw();
          if (!reduced) {
            this.rafId = requestAnimationFrame(loop);
          } else {
            this.rafId = null;
          }
        };
        this.rafId = requestAnimationFrame(loop);
      },

      stop() {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      },

      draw() {
        if (!this.ctx || !this.canvas) return;
        const w = this.canvas.clientWidth;
        const h = this.canvas.clientHeight;
        const ctx = this.ctx;
        ctx.clearRect(0, 0, w, h);

        // MOTION/PERF: read theme colours once per theme, not every frame
        const themeKey = document.documentElement.dataset.theme;
        if (this._colorKey !== themeKey) {
          const styles = getComputedStyle(document.documentElement);
          this._c = {
            accent: styles.getPropertyValue("--accent").trim() || "#38bdf8",
            success: styles.getPropertyValue("--success").trim() || "#4ade80",
            border: styles.getPropertyValue("--border-strong").trim() || "#475569",
            text: styles.getPropertyValue("--text-primary").trim() || "#f8fafc"
          };
          this._colorKey = themeKey;
        }
        const { accent, success, border, text } = this._c;

        const hub = { x: w * 0.5, y: h * 0.48, label: "Gateway Core" };
        const spokes = [
          { x: w * 0.18, y: h * 0.24, label: "Mesh VLANs", cat: "Networking" },
          { x: w * 0.82, y: h * 0.24, label: "ZFS / SMB", cat: "Storage" },
          { x: w * 0.18, y: h * 0.74, label: "WireGuard & DNS", cat: "Security" },
          { x: w * 0.82, y: h * 0.74, label: "4K Media & IoT", cat: "Media Players" }
        ];

        const activeCats = new Set(
          Model.state.solutions.filter((s) => Model.state.activeIds.has(s.id)).map((s) => s.category)
        );

        // Draw links & animated packets
        spokes.forEach((node, idx) => {
          const isLit = activeCats.has(node.cat) || (node.cat === "Media Players" && activeCats.has("Automation"));
          ctx.beginPath();
          ctx.moveTo(hub.x, hub.y);
          ctx.lineTo(node.x, node.y);
          ctx.strokeStyle = isLit ? accent : border;
          ctx.lineWidth = isLit ? 2 : 1;
          ctx.setLineDash(isLit ? [] : [4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          if (isLit) {
            const t = (this.tick + idx * 0.25) % 1;
            const px = hub.x + (node.x - hub.x) * t;
            const py = hub.y + (node.y - hub.y) * t;
            ctx.beginPath();
            ctx.arc(px, py, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = success;
            ctx.fill();
          }

          // Spoke node
          ctx.beginPath();
          ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
          ctx.fillStyle = isLit ? accent : border;
          ctx.fill();

          ctx.font = "600 11px system-ui, sans-serif";
          ctx.fillStyle = text;
          ctx.textAlign = "center";
          ctx.fillText(node.label, node.x, node.y + 25);
        });

        // MOTION: soft expanding halo on the gateway hub
        const ht = (this.tick * 0.6) % 1;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, 18 + ht * 16, 0, Math.PI * 2);
        ctx.strokeStyle = success;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.35 * (1 - ht);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Draw central gateway hub
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, 18, 0, Math.PI * 2);
        ctx.fillStyle = success;
        ctx.fill();

        ctx.font = "700 12px system-ui, sans-serif";
        ctx.fillStyle = text;
        ctx.textAlign = "center";
        ctx.fillText(hub.label, hub.x, hub.y - 25);
      }
    };

    /* ==========================================================================
       CONTROLLER: EVENT ORCHESTRATION, DEPLOYMENT SIMULATION & ROUTING
       ========================================================================== */
    const Controller = {
      deployTimers: new Map(),

      init() {
        Model.init();
        View.applyTheme(Model.state.theme);
        this.syncFromHash();
        this.renderAll();
        TopologyCanvas.init();
        this.bindEvents();
      },

      withViewTransition(fn) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (document.startViewTransition && !reduced) {
          document.startViewTransition(() => fn());
        } else {
          fn();
        }
      },

      renderAll() {
        View.renderKPIs(Model.getMetrics());
        View.renderCategoryPills(Model.getCategories(), Model.state.selectedCategory);
        View.renderSolutionsGrid(Model.getFilteredSolutions(), Model.state);
        TopologyCanvas.draw();

        if (Model.state.activeDetailId && View.els.detailDialog.open) {
          const item = Model.getSolutionById(Model.state.activeDetailId);
          View.renderDetailModal(item, {
            isActive: Model.state.activeIds.has(item.id),
            inStack: Model.state.stackQueue.has(item.id),
            completedSteps: Model.state.completedChecklist.get(item.id) || new Set()
          });
        }
        if (View.els.stackDialog.open) {
          const queued = Array.from(Model.state.stackQueue)
            .map((id) => Model.getSolutionById(id))
            .filter(Boolean);
          View.renderStackDrawer(queued, Model.state.activeIds);
        }
      },

      syncFromHash() {
        const hash = window.location.hash.replace(/^#/, "");
        if (!hash) return;
        const params = new URLSearchParams(hash);
        const cat = params.get("category");
        if (cat && Model.getCategories().some((c) => c.name === cat)) {
          Model.state.selectedCategory = cat;
        }
      },

      updateHash() {
        const params = new URLSearchParams();
        if (Model.state.selectedCategory !== "All") {
          params.set("category", Model.state.selectedCategory);
        }
        const nextHash = params.toString();
        history.replaceState(null, "", nextHash ? `#${nextHash}` : window.location.pathname);
      },

      triggerOneClickDeploy(id) {
        const item = Model.getSolutionById(id);
        if (!item) return;

        if (Model.state.activeIds.has(id)) {
          Model.deactivateSolution(id);
          this.renderAll();
          View.showToast(`Stopped ${item.name}`);
          return;
        }

        if (this.deployTimers.has(id)) return;

        let progress = 10;
        Model.state.deployingProgress.set(id, progress);
        this.renderAll();

        const intervalMs = Math.max(120, Math.floor((item.setupSeconds * 220) / 5));
        const timer = setInterval(() => {
          progress += 22;
          if (progress >= 100) {
            clearInterval(timer);
            this.deployTimers.delete(id);
            Model.completeDeployment(id);
            this.renderAll();
            View.showToast(`✓ Deployed ${item.name} (${item.telemetry.vlan})`);
          } else {
            Model.state.deployingProgress.set(id, progress);
            this.renderAll();
          }
        }, intervalMs);

        this.deployTimers.set(id, timer);
      },

      deployEntireStack() {
        const ids = Array.from(Model.state.stackQueue);
        let launched = 0;
        for (const id of ids) {
          if (!Model.state.activeIds.has(id) && !this.deployTimers.has(id)) {
            this.triggerOneClickDeploy(id);
            launched++;
          }
        }
        View.els.stackDialog.close();
        View.showToast(
          launched > 0
            ? `Provisioning ${launched} stacked module${launched > 1 ? "s" : ""}...`
            : "All modules in your stack are already active."
        );
      },

      async copyText(text, successMsg) {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
          } else {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.append(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          View.showToast(successMsg);
        } catch {
          View.showToast("Clipboard blocked — select snippet manually.");
        }
      },

      detectCapabilities() {
        const testStorage = () => {
          try {
            localStorage.setItem("__probe__", "1");
            localStorage.removeItem("__probe__");
            return true;
          } catch {
            return false;
          }
        };
        return [
          { label: "CSS Cascade Layers (@layer)", supported: typeof CSSLayerBlockRule !== "undefined", desc: "Deterministic style precedence across reset, tokens, layout, and components." },
          { label: "OKLCH & color-mix()", supported: CSS.supports("color", "oklch(0.7 0.15 200)"), desc: "Perceptually uniform dark, light, and high-contrast color tokens." },
          { label: "Container Queries (@container)", supported: CSS.supports("container-type", "inline-size"), desc: "Solution cards adapt telemetry grid columns to card width." },
          { label: "CSS @scope", supported: CSS.supports("selector(@scope (.x))") || "CSSScopeRule" in window, desc: "Encapsulates solution card styling without utility class bloat." },
          { label: "Native <dialog> Modals", supported: typeof HTMLDialogElement !== "undefined", desc: "Accessible top-layer focus management and Escape dismissal." },
          { label: "View Transitions API", supported: typeof document.startViewTransition === "function", desc: "Smooth GPU-composited transitions when switching categories or themes." },
          { label: "Scroll-Driven Animations", supported: CSS.supports("animation-timeline", "scroll()"), desc: "Hardware-accelerated top reading progress indicator." },
          { label: "Canvas 2D + ResizeObserver", supported: !!document.createElement("canvas").getContext && "ResizeObserver" in window, desc: "DPI-aware live home network mesh packet visualizer." },
          { label: "localStorage Persistence", supported: testStorage(), desc: "Saves active services, stack queue, and theme across reloads." }
        ];
      },

      bindEvents() {
        // Delegated click handler for cards, pills, and dialogs
        document.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-action]");
          if (!btn) return;
          const action = btn.dataset.action;
          const id = btn.dataset.id;

          if (action === "select-category") {
            this.withViewTransition(() => {
              Model.state.selectedCategory = btn.dataset.category;
              this.updateHash();
              this.renderAll();
            });
          } else if (action === "deploy-toggle") {
            this.triggerOneClickDeploy(id);
          } else if (action === "toggle-stack") {
            Model.toggleStackItem(id);
            this.renderAll();
            const item = Model.getSolutionById(id);
            if (item) {
              View.showToast(
                Model.state.stackQueue.has(id)
                  ? `Added "${item.name}" to One-Click Stack`
                  : `Removed "${item.name}" from Stack`
              );
            }
          } else if (action === "open-detail") {
            const item = Model.getSolutionById(id);
            if (!item) return;
            Model.state.activeDetailId = id;
            View.renderDetailModal(item, {
              isActive: Model.state.activeIds.has(id),
              inStack: Model.state.stackQueue.has(id),
              completedSteps: Model.state.completedChecklist.get(id) || new Set()
            });
            View.els.detailDialog.showModal();
          } else if (action === "close-dialog") {
            btn.closest("dialog")?.close();
          } else if (action === "copy-cli") {
            const item = Model.getSolutionById(id);
            if (item) this.copyText(item.cliSnippet, `Copied CLI config for ${item.name}`);
          } else if (action === "copy-stack-script") {
            const script = Array.from(Model.state.stackQueue)
              .map((sid) => Model.getSolutionById(sid))
              .filter(Boolean)
              .map((s) => `# === ${s.name} (${s.telemetry.vlan}) ===\n${s.cliSnippet}`)
              .join("\n\n");
            this.copyText(`#!/usr/bin/env bash\nset -euo pipefail\n\n${script}`, "Copied combined stack shell script");
          } else if (action === "deploy-stack-all") {
            this.deployEntireStack();
          } else if (action === "reset-filters") {
            Model.state.selectedCategory = "All";
            Model.state.searchQuery = "";
            document.getElementById("search-input").value = "";
            this.updateHash();
            this.renderAll();
          }
        });

        // Checklist step toggles inside detail dialog
        document.addEventListener("change", (e) => {
          const target = e.target;
          if (target.dataset.action === "toggle-step") {
            Model.toggleChecklistStep(target.dataset.id, Number(target.dataset.step));
          }
        });

        // Live search & sort
        const searchInput = document.getElementById("search-input");
        searchInput.addEventListener("input", (e) => {
          Model.state.searchQuery = e.target.value;
          View.renderSolutionsGrid(Model.getFilteredSolutions(), Model.state);
        });

        document.getElementById("sort-select").addEventListener("change", (e) => {
          this.withViewTransition(() => {
            Model.state.sortBy = e.target.value;
            View.renderSolutionsGrid(Model.getFilteredSolutions(), Model.state);
          });
        });

        // Topbar drawers & theme toggle
        document.getElementById("btn-open-stack").addEventListener("click", () => {
          const queued = Array.from(Model.state.stackQueue)
            .map((id) => Model.getSolutionById(id))
            .filter(Boolean);
          View.renderStackDrawer(queued, Model.state.activeIds);
          View.els.stackDialog.showModal();
        });

        document.getElementById("btn-open-capabilities").addEventListener("click", () => {
          View.renderCapabilitiesModal(this.detectCapabilities());
          View.els.capDialog.showModal();
        });

        document.getElementById("btn-cycle-theme").addEventListener("click", () => {
          this.withViewTransition(() => {
            const next = Model.cycleTheme();
            View.applyTheme(next);
            TopologyCanvas.draw();
          });
        });

        // Light-dismiss backdrop clicks on <dialog>
        [View.els.detailDialog, View.els.stackDialog, View.els.capDialog].forEach((dlg) => {
          dlg.addEventListener("click", (e) => {
            if (e.target === dlg) dlg.close();
          });
        });

        // Keyboard shortcuts: '/' focuses search, 'Esc' handled natively by <dialog>
        document.addEventListener("keydown", (e) => {
          if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
            if (!View.els.detailDialog.open && !View.els.stackDialog.open && !View.els.capDialog.open) {
              e.preventDefault();
              searchInput.focus();
            }
          }
        });

        window.addEventListener("hashchange", () => {
          this.syncFromHash();
          this.renderAll();
        });
      }
    };

    Controller.init();
