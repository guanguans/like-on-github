/**
 * LikeOnGitHub
 *
 * This file is part of the LikeOnGitHub; an opensource Google Chrome extension
 * http://github.com/idnan/like-on-github
 *
 * MIT (c) Adnan Ahmed <mahradnan@hotmail.com>
 */
(function () {

    var closeTimer = null;

    function appendLikeOnGithubHtml($container) {
        if (!($container instanceof jQuery)) {
            $container = $($container);
        }

        $container.append(Config.MAIN_TEMPLATE);
        return $container;
    }

    var Helper = {

        /**
         * Hides the log on github popup
         */
        closePopup: function () {

            clearTimeout(closeTimer);
            closeTimer = null;
            let $container = $(Config.EX_COTAINER);

            if ($container.length === 0) {
                return false;
            }

            Helper.resetPopupHtml();

            $(Config.EX_COTAINER).hide();
            $(Config.EX_INPUT_TITLE).val('');
            $(Config.EX_INPUT_URL).val('');
            $(Config.EX_INPUT_COMMENT).val('');

            return true;
        },

        /**
         * Gets the tab switcher element and makes it visible. If it cannot find the element creates it.
         */
        showPopup: function () {
            clearTimeout(closeTimer);
            closeTimer = null;
            let $container = $(Config.EX_COTAINER);

            // Some pages remove the tab switcher HTML by chance
            // so we check if the tab switcher was found and we re append if it is not found
            if ($container.length === 0) {
                appendLikeOnGithubHtml(Config.EX_CONTAINER_BODY);
                $container = $(Config.EX_COTAINER);
            }

            $container.show();
        },

        /**
         * Reset the html of the popup
         */
        resetPopupHtml: function () {

            $(Config.EX_BTN_SAVE).text('Save');

            $(Config.EX_ERROR_CONTAINER).hide();
            $(Config.EX_ERROR_LINE).html('');
        },

        /**
         * Validate the form fields
         */
        isFormValid: function () {

            let title = $(Config.EX_INPUT_TITLE).val().trim(),
                comment = $(Config.EX_INPUT_COMMENT).val().trim();

            let missing = [];
            if (!title) missing.push('Title');
            if (!comment) missing.push('Comment');
            if (missing.length) {
                showError('Missing required fields: ' + missing.join(', ') + '.');
                return false;
            }
            return true;
        },
    };

    /**
     * Configuration constants for the extension
     *
     * @type {Object}
     */
    var Config = {

        // Templates
        MAIN_TEMPLATE: '<div class="logh">' +
        '<h3>Like On GitHub</h3>' +
        '<div class="clogl">' +
        '<div class="lbllogh"><span class="reqlogh">*</span>Title (label for the link)</div>' +
        '<input type="text" name="title">' +
        '</div>' +
        '<div class="clogl">' +
        '<input type="hidden" name="url">' +
        '</div>' +
        '<div class="clogl">' +
        '<div class="lbllogh"><span class="reqlogh">*</span>Comment (commit message)</div>' +
        '<textarea name="comment"></textarea>' +
        '</div>' +
        '<div id="action-btns">' +
        '<div class="btn btn-primary" id="logh_btn_save">Save</div>' +
        '<div class="btn" id="logh_btn_cancel">Cancel</div>' +
        '</div>' +
        '<div class="elogh hlogh">' +
        '<p></p>' +
        '</div>' +
        '</div>',

        // References to DOM elements
        EX_COTAINER: '.logh',
        EX_INPUT_TITLE: '.logh input[name="title"]',
        EX_INPUT_URL: '.logh input[name="url"]',
        EX_INPUT_COMMENT: '.logh textarea[name="comment"]',
        EX_CONTAINER_BODY: 'body',
        EX_BTN_SAVE: '.logh #logh_btn_save',
        EX_BTN_CANCEL: '.logh #logh_btn_cancel',
        EX_ERROR_CONTAINER: '.logh .elogh',
        EX_ERROR_LINE: '.logh .elogh p',

        // Shortcut for activation
        MASTER_KEY: '⌘+⇧+l, ⌃+⇧+l',

        // Key codes for certain actions
        ESCAPE_KEY: 27,
    };

    /**
     * Houses all the browser related actions
     *
     * @type {Object}
     */
    var ActiveTab = {

        /**
         * Return current selected tab
         *
         * @returns {*}
         */
        get: function (callback) {

            chrome.runtime.sendMessage({type: 'getActiveTab'}, function (tab) {
                if (chrome.runtime.lastError) {
                    showError(chrome.runtime.lastError.message);
                    return;
                }
                callback(tab);
            });
        }
    };

    function showError(message) {
        $(Config.EX_ERROR_CONTAINER).show();
        $(Config.EX_ERROR_LINE).text(message);
    }

    function saveLike() {
        chrome.runtime.sendMessage({
            type: 'saveLike',
            params: {
                title: $(Config.EX_INPUT_TITLE).val(),
                url: $(Config.EX_INPUT_URL).val(),
                message: $(Config.EX_INPUT_COMMENT).val()
            }
        }, function (result) {
            $(Config.EX_BTN_SAVE).removeClass('saving').text('Save');
            if (chrome.runtime.lastError) {
                showError(chrome.runtime.lastError.message);
                return;
            }
            if (!result || !result.ok) {
                showError(result && result.error ? result.error : 'Could not save the link.');
                return;
            }

            var link;
            try {
                link = new URL(result.url);
            } catch (error) {
                showError('GitHub returned an invalid commit URL.');
                return;
            }
            if (link.protocol !== 'https:' || link.hostname !== 'github.com') {
                showError('GitHub returned an invalid commit URL.');
                return;
            }

            $(Config.EX_ERROR_CONTAINER).show();
            $(Config.EX_ERROR_LINE).empty().append('Link pushed: ')
                .append($('<a>').attr({href: link.href, target: '_blank', rel: 'noopener noreferrer'}).text('Click'))
                .append(' (Popup will auto close after 5 secs)');
            clearTimeout(closeTimer);
            closeTimer = setTimeout(function () {
                Helper.closePopup();
            }, 5000);
        });
    }

    /**
     * Main extension class
     *
     * @returns {{loadExtension: loadExtension, bindUI: bindUI}}
     * @constructor
     */
    function LikeOnGithub() {

        return {

            /**
             * Loads the extension in specified container
             *
             * @param $container
             */
            loadExtension: function ($container) {
                appendLikeOnGithubHtml($container);
                this.bindUI();
            },

            /**
             * Binds the UI elements for the extension
             */
            bindUI: function () {

                // close on escape key
                $(document).on('keyup', function (e) {
                    if (e.keyCode === Config.ESCAPE_KEY) {
                        Helper.closePopup();
                    }
                });

                // if clicked outside the popup
                $(document).on('mouseup', function (e) {
                    let container = $(Config.EX_COTAINER);

                    if (!container.is(e.target) && container.has(e.target).length === 0) {
                        Helper.closePopup();
                    }
                });

                // hide the switcher on blurring of input
                $(document).on('click', Config.EX_BTN_CANCEL, function () {
                    Helper.closePopup();
                });

                // hide the switcher on blurring of input
                $(document).on('click', Config.EX_BTN_SAVE, function () {

                    let saveBtn = $(Config.EX_BTN_SAVE);

                    if (saveBtn.hasClass('saving') || !Helper.isFormValid()) {
                        return false;
                    }

                    Helper.resetPopupHtml();

                    saveBtn.addClass('saving').text('Saving...');

                    saveLike();
                });

                // master key binding for which extension will be enabled
                key(Config.MASTER_KEY, function () {
                    Helper.showPopup();

                    $(Config.EX_INPUT_TITLE).focus();

                    // get the active tab
                    ActiveTab.get(function (activeTab) {

                        if (!activeTab) {
                            showError('Could not read the current page. Refresh it and try again.');
                            return false;
                        }

                        $(Config.EX_INPUT_TITLE).val(activeTab.title);
                        $(Config.EX_INPUT_URL).val(activeTab.url || window.location.href);
                        $(Config.EX_INPUT_COMMENT).val('New Link: ' + activeTab.title);
                    });
                });
            }
        };
    }

    $(document).ready(function () {
        var likeOnGithub = new LikeOnGithub();
        likeOnGithub.loadExtension(Config.EX_CONTAINER_BODY);
    });

})();
