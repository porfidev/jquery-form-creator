/// <reference types="jquery" preserve="true" />

/**
 * Created by elporfirio on 22/02/17.
 */
declare global {
  interface JQuery<TElement = HTMLElement> {
    jqueryFormCreator(options?: Options): JQuery<TElement> & FormCreator;
  }
}

export interface FieldProperty {
  field: string;
  value: string | boolean | string[];
}

export interface Field {
  type: string;
  form: FieldProperty[];
  _id?: number;
}

export interface Options {
  templatesFolder?: string;
  imagesFolder?: string;
  fields?: readonly Field[];
  onAfterFormRender?: (this: FormCreator) => void;
}

export interface FormCreator {
  init(element: JQuery): void;
  openModal(): void;
  openFieldTypeSelector(): void;
  closeModal(): void;
  getFields(): Field[];
  setFields(fields: readonly Field[]): void;
  getElement(): JQuery | null;
  removeFieldsForm(): void;
}

type Modal = JQuery & {
  modal(
    action: 'show' | 'hide' | { keyboard: boolean; backdrop: 'static' },
  ): Modal;
};

interface FormState extends FormCreator {
  fields: Field[];
  element: JQuery;
  divModal?: Modal;
  currentFieldType: string | null;
  tempOptions: string[];
  currentFieldToEdit: Field | null;
  newComponent: boolean;
  isEdit: boolean;
  templatesFolder: string;
  imagesFolder: string;
}

export default function register($: JQueryStatic): void {
  $.fn.jqueryFormCreator = function <TElement>(
    this: JQuery<TElement>,
    options?: Options,
  ) {
    const settings = $.extend(
      {
        templatesFolder: '../resources/templates/',
        imagesFolder: '../resources/images/',
        onAfterFormRender: function () {},
      },
      options,
    );

    //properties
    const self = this as JQuery<TElement> & FormState;
    self.fields = [];
    let nextFieldId = 0;

    self.currentFieldType = null;
    self.tempOptions = [];

    //Edicion
    self.currentFieldToEdit = null;

    self.newComponent = true;
    self.isEdit = false;
    self.templatesFolder = settings.templatesFolder.replace(/\/?$/, '/');
    self.imagesFolder = settings.imagesFolder.replace(/\/?$/, '/');
    const ready = $.Deferred<void>();
    let loadingModal = false;
    let fieldTemplateRequest: JQuery.jqXHR | undefined;

    //public methods
    /**
     * Inicializa el componente
     */
    self.init = function (element: JQuery) {
      if (!element) {
        throw new Error('jQuery container is required');
      }

      self.element = element;

      _setListeners();
      ready.resolve();
    };

    self.openModal = function () {
      openConfigurationModal();
    };

    self.openFieldTypeSelector = openFieldTypeSelector;

    self.closeModal = function () {
      self.divModal?.modal('hide');
    };

    self.getFields = function () {
      return self.fields;
    };

    self.setFields = function (fields) {
      self.fields = fields.map((field) => ({
        ...field,
        _id: generateTempId(),
        form: field.form.map(({ field, value }) => ({
          field,
          value: Array.isArray(value) ? [...value] : value,
        })),
      }));
      if (ready.state() === 'resolved') {
        cancelChanges();
        _renderFields();
      }
    };

    self.setFields(settings.fields ?? []);

    self.getElement = function () {
      return self.element ?? null;
    };

    self.removeFieldsForm = function () {
      self.divModal?.find('.form-field-configure').html('');
    };

    function openConfigurationModal(prepare?: () => void) {
      ready.done(function () {
        loadConfigurationModal(function (modal) {
          prepare?.();
          modal.modal('show');
        });
      });
    }

    function loadConfigurationModal(onReady: (modal: Modal) => void) {
      if (self.divModal) {
        onReady(self.divModal);
        return;
      }
      if (loadingModal) return;

      loadingModal = true;
      const templateUrl = new URL(
        self.templatesFolder + 'config-modal-template.html',
        document.baseURI,
      );
      const imagesUrl = new URL(self.imagesFolder, document.baseURI);

      $.get(templateUrl.href)
        .always(() => {
          loadingModal = false;
        })
        .done((result: string) => {
          const modal = $(result).filter('.modal') as Modal;
          modal
            .find<HTMLImageElement>('img[data-jfc-image]')
            .each(function () {
              this.src = new URL(this.dataset.jfcImage!, imagesUrl).href;
            });
          modal.on('click.formCreator', '.save-changes', saveChanges);
          modal.appendTo(self.element);
          self.divModal = modal.modal({
            keyboard: false,
            backdrop: 'static',
          });
          onReady(self.divModal);
        });
    }

    function _renderFields() {
      const tbody = self.element.find('.field-list-table tbody');
      tbody.children('.jfc-field-row').remove();
      tbody.find('.alert-info').parent().show();
      self.fields.forEach((field) => updateFieldList('add', field));
    }

    function removeFieldByFieldId(fieldId: number) {
      self.fields = $.grep(self.fields, function (element) {
        return element._id != fieldId;
      });

      if (self.fields.length == 0) {
        self.element
          .find('.field-list-table')
          .find('tbody')
          .find('.alert-info')
          .parent()
          .show();
      }
    }

    function openFieldTypeSelector() {
      openConfigurationModal(function () {
        resetFieldConfiguration();
        showSelectFieldType();
        self.element.trigger('showing-type-field');
      });
    }

    function editField(id: number) {
      openConfigurationModal(function () {
        self.tempOptions = [];
        self.currentFieldToEdit = getFieldconfiguration(id);
        if (!self.currentFieldToEdit) return;
        self.currentFieldType = self.currentFieldToEdit.type;
        renderFieldConfigurationTemplate(self.currentFieldType);
      });
    }

    // private methods
    /**
     * Agrega los eventos a los botones principales de agregar y guardar
     **/
    function _setListeners() {
      const addButtonSelector = '.jfc-main-actions .add-field-button';
      self.element.off('click.formCreator', addButtonSelector);
      self.element.on('click.formCreator', addButtonSelector, function (e) {
          e.preventDefault();
          e.stopPropagation();
          openFieldTypeSelector();
        });

        /** Acciones al mostrarse el cuadro de selección de tipo de campo **/
        self.element.on('showing-type-field', function () {
          self.divModal?.off('click.select-type-field');
          self.divModal?.on(
            'click.select-type-field',
            '.select-type-field',
            function () {
              renderFieldConfigurationTemplate($(this).data('type'));
            },
          );
        });

        self.element
          .find('.field-list-table')
          .off()
          .on('click', '.remove-field', function (e) {
            e.preventDefault();
            e.stopPropagation();
            //console.error('eliminando', $(this).data('id'));
            removeFieldByFieldId($(this).data('id'));
            $(this).parents('tr').remove();
          })
          .on('click', '.edit-field', function (e) {
            e.preventDefault();
            e.stopPropagation();
            editField($(this).data('id'));
            //fillFieldEdition($(this).data('id'));
          });

        self.element.on('field-added', function (_, data: Field) {
          data['_id'] = generateTempId();
          self.fields.push(data);
          updateFieldList('add', data);
          self.closeModal();
        });

        self.element.on(
          'field-updated',
          function (
            _,
            data: {
              current: Field;
              updated: Field;
            },
          ) {
            //TODO: find id and update
            _updateFields(data.updated, data.current);
            updateFieldList('update', data.updated, data.current._id);
            self.closeModal();
          },
        );

        /**
         * Actions triggered after render form configuration template
         */
        self.element.off('form-rendered').on('form-rendered', function () {
          if (typeof settings.onAfterFormRender == 'function') {
            settings.onAfterFormRender.call(self);
          }
          if (self.currentFieldToEdit != null) {
            fillFieldConfiguration();
          }
          showFieldConfiguration();
        });


    }

    function _updateFields(updated: Field, current: Field) {
      const id = current._id;
      updated._id = id;

      self.fields = $.map(self.fields, function (field) {
        if (field._id == id) {
          return updated;
        }
        return field;
      });
    }

    function fillFieldConfiguration() {
      $.each(self.currentFieldToEdit?.form ?? [], function (_, element) {
        if (element.field == 'required' && element.value.toString() == 'true') {
          $('[name="' + element.field + '"]').prop('checked', true);
        } else if (element.field == 'options' && Array.isArray(element.value)) {
          element.value.forEach(function (optval) {
            self.tempOptions.push(optval);

            const row = $('<tr>');
            row.append($('<td>').text(optval));
            row.append(
              '<td><button class="btn btn-danger btn-remove-option"><i class="fa fa-remove"></i> remove</button></td>',
            );
            self.element.find('.option-table tbody').append(row);
          });
        } else {
          $('[name="' + element.field + '"]').val(
            typeof element.value === 'boolean'
              ? String(element.value)
              : element.value,
          );
        }
      });
    }

    /**
     * Show type field selection screen
     */
    function showSelectFieldType() {
      self.element.find('.select-form-field-type').stop(true, true).show();
      self.element.find('.form-field-configure').stop(true, true).empty().hide();
      self.element.find('.cancel-changes').off().on('click', cancelChanges);
      self.divModal?.find('.save-changes').hide();
    }

    /**
     * Show configuration form screen
     */
    function showFieldConfiguration() {
      self.element.find('.select-form-field-type').slideUp();
      self.element.find('.form-field-configure').slideDown();
    }

    function getFieldconfiguration(fieldId: number) {
      const fieldToEdit = $.grep(self.fields, function (element) {
        return element['_id'] === fieldId;
      });

      return fieldToEdit[0];
    }

    function generateTempId() {
      return ++nextFieldId;
    }

    function resetFieldConfiguration() {
      fieldTemplateRequest?.abort();
      fieldTemplateRequest = undefined;
      self.tempOptions = [];
      self.currentFieldType = null;
      self.currentFieldToEdit = null;
    }

    function cancelChanges() {
      resetFieldConfiguration();
      self.closeModal();
    }

    function collectFieldProperties(form: HTMLFormElement): FieldProperty[] {
      const controls = $(form).find<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >('input, select, textarea');

      return $.map(controls.get(), function (control): FieldProperty | undefined {
        if (
          !control.name ||
          control.name === 'new-option' ||
          $(control).is(':disabled')
        ) {
          return;
        }

        return {
          field: control.name,
          value:
            control instanceof HTMLInputElement && control.type === 'checkbox'
              ? control.checked
              : control.value,
        };
      });
    }

    function applyFieldRules(
      type: string,
      properties: FieldProperty[],
    ): string | undefined {
      switch (type) {
        case 'option-list':
        case 'check-list': {
          const options = self.tempOptions.filter((option) => option.trim());
          if (options.length === 0) {
            return 'Add at least one option before saving.';
          }
          properties.push({ field: 'options', value: options });
          break;
        }
      }
      return undefined;
    }

    function saveChanges(e: JQuery.TriggeredEvent) {
      e.preventDefault();
      e.stopPropagation();

      const type = self.currentFieldType;
      const form = self.divModal
        ?.find<HTMLFormElement>('.form-field-configure form')
        .get(0);
      if (!type || !form) return;

      $(form).children('.jfc-configuration-error').remove();
      if (!form.reportValidity()) return;

      const properties = collectFieldProperties(form);
      const error = applyFieldRules(type, properties);
      if (error) {
        $('<div class="alert alert-danger jfc-configuration-error" role="alert">')
          .text(error)
          .prependTo(form);
        return;
      }

      const changesToSubmit: Field = { type, form: properties };
      self.tempOptions = [];

      if (self.currentFieldToEdit != null) {
        self.element.trigger('field-updated', {
          current: self.currentFieldToEdit,
          updated: changesToSubmit,
        });
        self.currentFieldToEdit = null;
      } else {
        self.element.trigger('field-added', changesToSubmit);
      }
    }

    function _removeEmptyMessage() {
      self.element
        .find('.field-list-table tbody .alert')
        .parent()
        .hide();
    }

    function updateFieldList(
      update: 'add' | 'update',
      data: Field,
      id?: number,
    ) {
      if (self.fields.length > 0) {
        _removeEmptyMessage();
      }
      const tbody = self.element.find('.field-list-table').find('tbody');

      const fieldId = id ?? data._id;
      const row = $('<tr class="jfc-field-row">');
      row.append($('<td>').text(getFieldValue('fieldname', data.form)));
      row.append(
        $('<td>')
          .text(data.type)
          .append(
            '<br>',
            document.createTextNode(getFieldValue('fieldtype', data.form)),
          ),
      );

      const validation = $('<td>').append(
        $('<span class="badge text-bg-info">').text(
          getFieldValue('typevalidation', data.form),
        ),
        '<br>',
      );
      if (getFieldValue('required', data.form) === 'true') {
        validation.append('<span class="badge text-bg-danger">required</span>');
      }
      row.append(validation);
      row.append(
        $('<td>').append(
          $('<button class="btn btn-info btn-sm edit-field">')
            .attr('data-id', String(fieldId))
            .html('<i class="fa fa-pencil"></i> edit'),
          document.createTextNode(' '),
          $('<button class="btn btn-outline-danger btn-sm remove-field">')
            .attr('data-id', String(fieldId))
            .html('<i class="fa fa-remove"></i> remove'),
        ),
      );

      if (update === 'add') {
        tbody.append(row);
      } else {
        tbody
          .find('button.edit-field[data-id="' + fieldId + '"]')
          .closest('tr')
          .replaceWith(row);
      }
    }

    function getFieldValue(fieldType: string, fieldArray: FieldProperty[]) {
      const objeto = $.grep(fieldArray, function (element) {
        return element.field == fieldType;
      });

      //objeto[0].value
      return objeto[0] !== undefined ? objeto[0].value.toString() : '';
    }

    /**
     * Get and render field configuration template by type, and add events
     * @param type
     */
    function renderFieldConfigurationTemplate(type: string) {
      self.currentFieldType = type;
      fieldTemplateRequest?.abort();
      const configuration = self.element.find('.form-field-configure').empty();
      fieldTemplateRequest = $.get(self.templatesFolder + type + '-template.html')
        .always(() => {
          fieldTemplateRequest = undefined;
        })
        .done((template: string) => {
          configuration.html(template);
          // Special cases
          if (type === 'input-data') {
            const fieldType = configuration.find<HTMLSelectElement>('select[name="fieldtype"]');
            const validation = configuration.find<HTMLSelectElement>('select[name="typevalidation"]');
            const customValidation = configuration.find('.regular-expresion');

            validation.on('change', function () {
              const enabled = !this.disabled && this.value === 'custom';
              customValidation.toggle(enabled).find('input').prop('disabled', !enabled);
            });

            fieldType.on('change', function () {
              validation.prop('disabled', this.value === 'password').triggerHandler('change');
            });
          } else if (type == 'option-list' || type == 'check-list') {
            self.element
              .find('.option-table')
              .on('click', '.btn-remove-option', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const parentTR = $(this).parents('tr');
                self.tempOptions = $.grep(self.tempOptions, function (element) {
                  //TODO: improve delete by ID
                  const currentValue = parentTR.find('td').first().text();
                  return element != currentValue;
                });

                //Remove from view
                ////console.info(self.tempOptions);
                parentTR.remove();
              });

            configuration.find('.add-option').on('click', function () {
              const currentInput = $(this)
                .closest('tr')
                .find<HTMLInputElement>('input');
              const value = currentInput.get(0)?.value.trim() ?? '';
              if (!value) return;

              self.tempOptions.push(value);
              currentInput.val('');
              configuration.find('.jfc-configuration-error').remove();

              const row = $('<tr>').append(
                $('<td>').text(value),
                $('<td>').append(
                  $('<button type="button" class="btn btn-danger btn-remove-option">')
                    .append(
                      $('<i class="fa fa-remove" aria-hidden="true">'),
                      document.createTextNode(' remove'),
                    ),
                ),
              );
              configuration.find('.option-table tbody').append(row);
            });
          } else if (type == 'text') {
            //TODO: check special situations
          } else if (type == 'button') {
            //TODO: check special situations
            console.log('Button clicked');
          }
          self.divModal?.find('.save-changes').show();
          self.element.find('.cancel-changes').off().on('click', cancelChanges);

          //WHEN DONE
          self.element.trigger('form-rendered');
          configuration.find('select[name="fieldtype"]').triggerHandler('change');
        });

      configuration
        .off('click.fieldConfiguration', '.btn-back')
        .on('click.fieldConfiguration', '.btn-back', function (e) {
          e.preventDefault();
          e.stopPropagation();
          openFieldTypeSelector();
        });
    }

    // Attach plugin
    return self.each(function () {
      const container = $(this as HTMLElement);

      const templateUrl = new URL(
        self.templatesFolder + 'form-creator-template.html',
        document.baseURI,
      );

      $.get(templateUrl.href).then((result: string) => {
        container.html(result);
        self.init(container);
      });
    });
  };
}
