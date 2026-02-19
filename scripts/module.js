const MODULE_ID = "fallout-resize-sheet";

/**
 * Ouvre une popup pour saisir la largeur, puis l'enregistre + applique.
 * @param {Application|null} targetApp - si fourni, applique aussi sur cette fenêtre.
 */
async function openWidthDialog(targetApp = null) {
    const current = Number(game.settings.get(MODULE_ID, "sheetWidth") ?? 0);

    const content = `
    <form>
      <div class="form-group">
        <label>Largeur de feuille (px)</label>
        <div class="form-fields">
          <input type="number" name="width" min="200" step="10" value="${current || ""}" placeholder="ex: 900" />
        </div>
        <p class="notes">
          Met 0 ou vide pour désactiver (retour au comportement normal).
        </p>
      </div>
    </form>
  `;

    return new Promise((resolve) => {
        new Dialog({
            title: "Forcer la largeur des sheets",
            content,
            buttons: {
                save: {
                    icon: '<i class="fas fa-save"></i>',
                    label: "Enregistrer",
                    callback: async (html) => {
                        const raw = html.find('input[name="width"]').val();
                        const width = raw === "" ? 0 : Number(raw);

                        if (Number.isNaN(width) || width < 0) {
                            ui.notifications.warn("Valeur invalide.");
                            resolve(false);
                            return;
                        }

                        await game.settings.set(MODULE_ID, "sheetWidth", width);

                        // Applique immédiatement :
                        if (targetApp) applyWidthToApp(targetApp, width);
                        applyWidthToAllOpenSheets(width);

                        resolve(true);
                    }
                },
                disable: {
                    icon: '<i class="fas fa-ban"></i>',
                    label: "Réinitialiser",
                    callback: async () => {
                        await game.settings.set(MODULE_ID, "sheetWidth", 0);
                        applyWidthToAllOpenSheets(0);
                        resolve(true);
                    }
                },
                cancel: {
                    icon: '<i class="fas fa-times"></i>',
                    label: "Annuler",
                    callback: () => resolve(false)
                }
            },
            default: "save"
        }).render(true);
    });
}

/**
 * Applique une largeur à une Application (si c'est une sheet) via setPosition.
 */
function applyWidthToApp(app, width) {
    try {
        if (!app?.element) return;

        const el = app.element instanceof jQuery ? app.element : $(app.element);
        const win = el.closest(".window-app");
        if (!win.length || !win.hasClass("sheet")) return;

        const windowEl = win[0];
        const appEl = el[0];
        const contentEl = win.find(".window-content")[0];

        // ===============================
        // RESET → retour comportement normal Foundry
        // ===============================
        if (!width || width <= 0) {

            // retire tous les styles forcés
            ["width", "max-width", "left"].forEach(p =>
                windowEl.style.removeProperty(p)
            );

            if (contentEl) {
                ["min-width", "width", "overflow"].forEach(p =>
                    contentEl.style.removeProperty(p)
                );
            }

            if (appEl) {
                ["min-width", "width"].forEach(p =>
                    appEl.style.removeProperty(p)
                );
            }

            // force Foundry à recalculer sa taille native
            setTimeout(() => {
                app.setPosition({});
            }, 10);

            return;
        }

        // ===============================
        // MODE WIDTH FORCÉ
        // ===============================
        app.setPosition({ width });

        windowEl.style.setProperty("width", `${width}px`, "important");
        windowEl.style.setProperty("max-width", "none", "important");

        if (contentEl) {
            contentEl.style.setProperty("min-width", "0", "important");
            contentEl.style.setProperty("width", "100%", "important");
            contentEl.style.setProperty("overflow", "hidden", "important");
        }

        if (appEl) {
            appEl.style.setProperty("min-width", "0", "important");
            appEl.style.setProperty("width", "100%", "important");
        }

        // re-apply après le render du système
        setTimeout(() => {
            app.setPosition({ width });
            windowEl.style.setProperty("width", `${width}px`, "important");
        }, 50);

    } catch (e) {
        console.error("[fallout-resize-sheet]", e);
    }
}



/**
 * Applique la largeur à toutes les sheets ouvertes.
 */
function applyWidthToAllOpenSheets(width) {
    // ui.windows = toutes les fenêtres ouvertes, indexées par appId
    for (const app of Object.values(ui.windows)) {
        applyWidthToApp(app, width);
    }
}

/**
 * Ajoute un bouton dans l'entête des fenêtres .sheet
 */
function injectHeaderButton(app, html) {
    try {
        const win = html?.closest?.(".window-app");
        if (!win?.length || !win.hasClass("sheet")) return;

        // évite doublons
        if (html.find(".hdt-force-sheet-width-btn").length) return;

        const btn = $(`
      <a class="header-button control hdt-force-sheet-width-btn" title="Forcer la largeur">
        <i class="fas fa-arrows-left-right"></i>
        Largeur
      </a>
    `);

        btn.on("click", () => openWidthDialog(app));

        // Ajoute à droite dans la barre de header
        html.find(".window-header .window-title").after(btn);
    } catch (e) {
        console.error(`[${MODULE_ID}] injectHeaderButton error`, e);
    }
}

/**
 * Hook générique : se déclenche pour *toutes* les Applications rendues.
 * On filtre uniquement les fenêtres ayant .sheet.
 */
Hooks.on("renderApplication", (app, html) => {
    if (!game.user?.isGM) {
        // si tu veux que tout le monde puisse le faire, supprime ce bloc
        // return;
    }

    injectHeaderButton(app, html);

    const width = Number(game.settings.get(MODULE_ID, "sheetWidth") ?? 0);
    if (width > 0) applyWidthToApp(app, width);
});

Hooks.once("init", () => {
    game.settings.register("fallout-resize-sheet", "sheetWidth", {
        name: "Largeur des sheets (px)",
        hint: "Largeur forcée pour toutes les fenêtres avec la classe .sheet. 0 = désactivé.",
        scope: "client",
        config: true,
        type: Number,
        default: 0
    });

    // API globale (robuste pour macro)
    globalThis.FalloutResizeSheet = {
        openWidthDialog,
        applyWidthToAllOpenSheets
    };
});


Hooks.once("ready", () => {
    const width = Number(game.settings.get(MODULE_ID, "sheetWidth") ?? 0);
    if (width > 0) applyWidthToAllOpenSheets(width);
});
